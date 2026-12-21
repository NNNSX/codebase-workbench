// Codebase Workbench — Repo Data Layer
// Minimal fields below work out-of-the-box with auto-generated symbol outlines, smart previews,
// and local dependency navigation. Populate fileMeta / hotspots / archDiagram / modRecipes /
// symbolNotes / jargon to turn key files into a deeply curated interactive guide.
// See the codebase-workbench skill's references/data_schema.md for the full schema.
window.WORKBENCH_DATA = {
  repoName: "{{REPO_NAME}}",
  repoUrl: "{{REPO_URL}}",
  storagePrefix: "{{STORAGE_PREFIX}}",
  // Optional: pin key entry files to the front of their drawer folder
  coreOrder: [],
  // Optional curated annotations (all line anchors are verified by scripts/audit_data.js):
  fileMeta: {},
  hotspots: {},
  symbolNotes: {},
  archDiagram: { nodes: [] },
  modRecipes: [],
  jargon: {}
};
