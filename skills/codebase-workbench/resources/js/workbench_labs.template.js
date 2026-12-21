// Optional per-file interactive labs mounted inside the floating inspector's analysis pane.
// Each entry maps a repo-relative file path to an array of { id, label, mount(el, api) } objects.
// `api` provides:
//   - api.focusRange(startLine, endLine, label)  // highlights & scrolls the source pane in amber
//   - api.onCleanup(fn)                          // called when switching tabs/files or closing inspector
window.WORKBENCH_FILE_LABS = {};
