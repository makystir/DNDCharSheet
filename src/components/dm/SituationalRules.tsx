import { SITUATIONAL_RULES } from '../../data/situational-rules';
import { Card } from '../shared/Card';
import styles from './dm.module.css';
import enc from './encounter.module.css';

/** Mounted combat, underwater combat and cover, as the books word them, for quick lookup mid-fight. */
export function SituationalRules() {
  return (
    <Card>
      <details>
        <summary>Situational rules (mounted, underwater, cover)</summary>
        <div className={styles.stack}>
          {SITUATIONAL_RULES.map((rule) => (
            <section key={rule.id} aria-label={rule.title} data-testid={`situational-${rule.id}`}>
              <h3>{rule.title}</h3>
              <div className={styles.muted}>{rule.source}</div>
              {rule.parts.map((p) => (
                <p key={p.heading}>
                  <strong>{p.heading}. </strong>
                  {p.text}
                </p>
              ))}
              {rule.table && (
                <div className={enc.tableWrap}>
                  <table className={enc.dataTable}>
                    <caption className={styles.muted}>{rule.table.caption}</caption>
                    <thead>
                      <tr>
                        {rule.table.headers.map((h) => (
                          <th key={h} scope="col">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rule.table.rows.map((r) => (
                        <tr key={r[0]}>
                          {r.map((cell, i) => (
                            <td key={i}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      </details>
    </Card>
  );
}
