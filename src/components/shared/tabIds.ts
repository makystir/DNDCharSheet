/** Ids that tie a tab to its tabpanel (see AccessibleTabs). */
export const tabIdFor = (idBase: string, id: string) => `${idBase}-tab-${id}`;
export const panelIdFor = (idBase: string, id: string) => `${idBase}-panel-${id}`;
