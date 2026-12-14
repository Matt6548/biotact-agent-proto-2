// Keep the replay's existing checks in a pure function so runtime errors can
// be tested independently of downloading clips and running the Pose model.
export function passesClipCheck(row, base) {
  if (row.clip === 'boxing') {
    return !(row.errors > 0 || row.rejected || row.matched !== row.bursts.length ||
      row.validMs < base.validMs || base.bursts.some((b, i) => b.hits && !row.bursts[i].hits));
  }
  return !(row.errors > 0 || row.strikes || row.rejected || row.rawCycles !== 6 ||
    row.validCycles < base.validCycles || !row.validCycles || row.validMs < base.validMs ||
    base.labels.some((label, i) => label.okUp && label.okDown &&
      !(row.labels[i].okUp && row.labels[i].okDown)));
}
