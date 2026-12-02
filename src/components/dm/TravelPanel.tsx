/**
 * Travel panel of the DM Reference page: the Travel Terrain table, a stage planner that can move the campaign clock,
 * Extended Travel and Special Movement calculators, and the Weather roll (DMG 2024 ch. 2 "Travel"; pace distances from
 * the PHB 2024 Travel Pace table). Stage inputs are page state only and are not saved.
 */
import { useMemo, useState } from 'react';
import {
  JOURNEY_STEPS,
  PACE_EFFECT,
  PACE_LABEL,
  TRAVEL_PACE_RULES,
  TRAVEL_SOURCE,
  TRAVEL_TERRAIN,
  WEATHER_NOTE,
  WEATHER_PRECIPITATION,
  WEATHER_TEMPERATURE,
  WEATHER_WIND,
  type TravelPace,
} from '../../data/dmg-travel';
import { activeCampaign } from '../../logic/dm-campaign';
import { advanceClock, clockOf, formatDayLabel, formatTimeOfDay } from '../../logic/dm-clock';
import { clockNow } from '../../logic/dm-mode';
import { createDefaultRng } from '../../logic/random';
import {
  effectivePace,
  extendedTravelDc,
  hoursBreakdown,
  maxPaceFor,
  specialMovement,
  rollWeather,
  stageLabel,
  stageResult,
  terrainById,
  weatherText,
  type WeatherRoll,
} from '../../logic/dm-travel';
import { Card } from '../shared/Card';
import { CalculatedValue } from '../shared/CalculatedValue';
import type { DmApi } from './dmApi';
import { EntryActions, RefTableView } from './ReferenceParts';
import pr from './prices.module.css';
import styles from './dm.module.css';

interface PanelProps {
  dm: DmApi;
  onNotify: (text: string) => void;
}

const num = (raw: string) => (raw.trim() === '' ? NaN : Number(raw));

export function TravelPanel({ dm, onNotify }: PanelProps) {
  const campaign = activeCampaign(dm.data);
  const [terrainId, setTerrainId] = useState('forest');
  const [pace, setPace] = useState<TravelPace>('normal');
  const [goodRoad, setGoodRoad] = useState(false);
  const [slowed, setSlowed] = useState(false);
  const [miles, setMiles] = useState('');
  const [hourRaw, setHourRaw] = useState('');
  const [speedRaw, setSpeedRaw] = useState('');
  const [specialHours, setSpecialHours] = useState('8');
  const [weather, setWeather] = useState<WeatherRoll | null>(null);

  const terrain = terrainById(terrainId) ?? TRAVEL_TERRAIN[0];
  const max = maxPaceFor(terrain, goodRoad);
  const used = effectivePace(pace, max, slowed);
  const milesNum = num(miles);
  const stage = useMemo(() => stageResult(milesNum, used), [milesNum, used]);
  const dc = extendedTravelDc(num(hourRaw));
  const special = specialMovement(num(speedRaw), num(specialHours));

  const advance = () => {
    if (!campaign || !stage) return;
    const label = `Travel ${milesNum} mi (${terrain.name})`;
    const next = advanceClock(dm.data, campaign.id, stage.clockMinutes, label, clockNow());
    dm.replace(next);
    const c = clockOf(activeCampaign(next));
    onNotify(`Clock moved ${stage.fullDays > 0 ? `${stage.fullDays} ${stage.fullDays === 1 ? 'day' : 'days'}` : stageLabel(stage)} to ${formatDayLabel(c.day)}, ${formatTimeOfDay(c.minutes)}. Undo it on the Campaign page.`);
  };

  return (
    <div>
      <p className={styles.muted}>{TRAVEL_SOURCE}. Pace distances are from the Player&apos;s Handbook Travel Pace table.</p>
      <Card>
        <h2 className={styles.pageTitle}>Travel Terrain</h2>
        <div className={pr.tableWrap}>
          <table className={pr.table}>
            <thead>
              <tr>
                <th scope="col">Terrain</th>
                <th scope="col">Maximum Pace</th>
                <th scope="col">Encounter Distance</th>
                <th scope="col">Foraging DC</th>
                <th scope="col">Navigation DC</th>
                <th scope="col">Search DC</th>
              </tr>
            </thead>
            <tbody>
              {TRAVEL_TERRAIN.map((t) => (
                <tr key={t.id}>
                  <th scope="row">{t.name}</th>
                  <td>{t.maxPace ? PACE_LABEL[t.maxPace] : 'Special'}{t.paceNote ? (t.maxPace ? '*' : '\u2020') : ''}</td>
                  <td>{t.encounterDistance}</td>
                  <td>{t.foragingDc}</td>
                  <td>{t.navigationDc}</td>
                  <td>{t.searchDc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {TRAVEL_TERRAIN.filter((t) => t.paceNote).map((t) => (
          <p key={t.id} className={styles.muted}>
            {t.maxPace ? '*' : '\u2020'} {t.paceNote}
          </p>
        ))}
      </Card>

      <Card>
        <h2 className={styles.pageTitle}>Journey stage</h2>
        <div className={pr.filters}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Terrain</span>
            <select className={styles.input} value={terrainId} onChange={(e) => setTerrainId(e.target.value)}>
              {TRAVEL_TERRAIN.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Chosen pace</span>
            <select className={styles.input} value={pace} onChange={(e) => setPace(e.target.value as TravelPace)}>
              {(['slow', 'normal', 'fast'] as const).map((p) => (
                <option key={p} value={p}>
                  {PACE_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Stage length (miles)</span>
            <input className={styles.input} type="number" min={0} inputMode="decimal" value={miles} onChange={(e) => setMiles(e.target.value)} />
          </label>
        </div>
        <div className={pr.actions}>
          <label className={pr.check2}>
            <input type="checkbox" checked={goodRoad} onChange={(e) => setGoodRoad(e.target.checked)} />
            Good road
          </label>
          <label className={pr.check2}>
            <input type="checkbox" checked={slowed} onChange={(e) => setSlowed(e.target.checked)} />
            A traveler&apos;s Speed is half or less of normal
          </label>
        </div>
        <p data-testid="stage-pace">
          Pace used: <strong>{PACE_LABEL[used]}</strong>
          {max ? ` (maximum ${PACE_LABEL[max]}${goodRoad ? ', raised one step by the good road' : ''})` : ' (the vehicle sets its own speed in Waterborne terrain)'}. {PACE_EFFECT[used]}
        </p>
        <p>
          Foraging DC {terrain.foragingDc}, Navigation DC {terrain.navigationDc}, Search DC {terrain.searchDc}, Encounter Distance {terrain.encounterDistance}.
        </p>
        {stage ? (
          <p data-testid="stage-time">
            Travel time:{' '}
            <CalculatedValue label="Travel time (hours)" breakdown={hoursBreakdown(stage, milesNum)}>
              {stageLabel(stage)}
            </CalculatedValue>{' '}
            ({stage.hours} hours of travel at {stage.milesPerHour} miles per hour).
          </p>
        ) : (
          <p className={styles.muted}>Enter the stage length to see how long it takes.</p>
        )}
        <div className={styles.row}>
          <button type="button" className={styles.btn} onClick={advance} disabled={!campaign || !stage}>
            Move the clock by this stage
          </button>
          {!campaign && <span className={styles.muted}>Create a campaign to use the clock.</span>}
        </div>
        <p className={styles.muted}>Each full 8 hours of travel moves the clock one day; any hours left over move it by those hours.</p>
      </Card>

      <Card>
        <h2 className={styles.pageTitle}>Extended Travel</h2>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Hour of travel just finished (9 or more)</span>
          <input className={styles.input} type="number" min={1} value={hourRaw} onChange={(e) => setHourRaw(e.target.value)} />
        </label>
        <p data-testid="extended-dc">
          {dc ? (
            <>
              Each character makes a Constitution saving throw, DC{' '}
              <CalculatedValue label="Extended Travel save DC" breakdown={dc}>
                {dc.total}
              </CalculatedValue>
              , or gains 1 Exhaustion level.
            </>
          ) : (
            'No saving throw is needed up to 8 hours of travel in a day.'
          )}
        </p>
      </Card>

      <Card>
        <h2 className={styles.pageTitle}>Special Movement</h2>
        <div className={pr.filters}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Speed (feet)</span>
            <input className={styles.input} type="number" min={0} value={speedRaw} onChange={(e) => setSpeedRaw(e.target.value)} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Hours traveled</span>
            <input className={styles.input} type="number" min={0} value={specialHours} onChange={(e) => setSpecialHours(e.target.value)} />
          </label>
        </div>
        {special ? (
          <p data-testid="special-movement">
            Miles per hour{' '}
            <CalculatedValue label="Miles per hour" breakdown={{ total: special.milesPerHour, components: [{ label: `Speed ${num(speedRaw)} \u00f7 10`, value: special.milesPerHour }] }}>
              {special.milesPerHour}
            </CalculatedValue>
            . Miles per day: Normal{' '}
            <CalculatedValue label="Normal miles per day" breakdown={{ total: special.normalPerDay, components: [{ label: `${special.milesPerHour} miles per hour \u00d7 ${num(specialHours)} hours`, value: special.normalPerDay }] }}>
              {special.normalPerDay}
            </CalculatedValue>
            , Fast{' '}
            <CalculatedValue label="Fast miles per day" breakdown={{ total: special.fastPerDay, components: [{ label: `${special.normalPerDay} \u00d7 1\u2153, rounded down`, value: special.fastPerDay }] }}>
              {special.fastPerDay}
            </CalculatedValue>
            , Slow{' '}
            <CalculatedValue label="Slow miles per day" breakdown={{ total: special.slowPerDay, components: [{ label: `${special.normalPerDay} \u00d7 2/3, rounded down`, value: special.slowPerDay }] }}>
              {special.slowPerDay}
            </CalculatedValue>
            .
          </p>
        ) : (
          <p className={styles.muted}>Enter a Speed to translate it into miles per day.</p>
        )}
      </Card>

      <Card>
        <h2 className={styles.pageTitle}>Weather</h2>
        <p>{WEATHER_NOTE}</p>
        <div className={styles.row}>
          <button type="button" className={styles.btn} onClick={() => setWeather(rollWeather(createDefaultRng()))}>
            Roll weather
          </button>
        </div>
        {weather && (
          <>
            <p data-testid="weather-result">
              Temperature: {weather.temperature.text} (rolled {weather.temperature.roll}). Wind: {weather.wind.text} (rolled {weather.wind.roll}). Precipitation:{' '}
              {weather.precipitation.text} (rolled {weather.precipitation.roll}).
            </p>
            <EntryActions dm={dm} onNotify={onNotify} name="Weather" text={weatherText(weather)} />
          </>
        )}
        <RefTableView table={{ caption: 'Weather: temperature (1d20)', headers: ['1d20', 'Temperature'], rows: WEATHER_TEMPERATURE.map((t) => [`-`, t.text]) }} />
        <RefTableView table={{ caption: 'Weather: wind and precipitation (1d20)', headers: ['1d20', 'Wind', 'Precipitation'], rows: WEATHER_WIND.map((w, i) => [`-`, w.text, WEATHER_PRECIPITATION[i].text]) }} />
      </Card>

      <Card>
        <h2 className={styles.pageTitle}>Travel pace rules</h2>
        {TRAVEL_PACE_RULES.map((r) => (
          <p key={r.heading}>
            <strong>{r.heading}.</strong> {r.text}
          </p>
        ))}
        <h2 className={styles.pageTitle}>Running the stages</h2>
        {JOURNEY_STEPS.map((r) => (
          <p key={r.heading}>
            <strong>{r.heading}.</strong> {r.text}
          </p>
        ))}
      </Card>
    </div>
  );
}
