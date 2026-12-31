// What is mounted where, from the text of /proc/self/mountinfo (story 2.21, D-5). No side effects.

/** The mount points, its fifth field, with the file's octal escapes (a space is \040) undone. */
export function mountPoints(mountinfo) {
  return mountinfo
    .split("\n")
    .map((line) => line.split(" ")[4])
    .filter((point) => point !== undefined)
    .map((point) => point.replace(/\\([0-7]{3})/g, (_, code) => String.fromCharCode(parseInt(code, 8))));
}
