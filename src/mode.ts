import * as constants from "./constants.ts";

const MODE_FORMATTERS = new Map<string, (mode: number) => string>([
  ["s", formatSymbolicMode],
  ["b", (mode) => mode.toString(2).padStart(16, "0")],
  ["o", (mode) => mode.toString(8).padStart(6, "0")],
  ["d", (mode) => mode.toString(10)],
  ["x", (mode) => mode.toString(16).padStart(4, "0")],
  ["X", (mode) => mode.toString(16).toUpperCase().padStart(4, "0")],
]);

const FILE_TYPE_CHARS = new Map<number, string>([
  [constants.S_IFSOCK, "s"],
  [constants.S_IFLNK, "l"],
  [constants.S_IFREG, "-"],
  [constants.S_IFBLK, "b"],
  [constants.S_IFDIR, "d"],
  [constants.S_IFCHR, "c"],
  [constants.S_IFIFO, "p"],
]);

const PERMISSION_GROUPS = [
  [constants.S_IRUSR, constants.S_IWUSR, constants.S_IXUSR, constants.S_ISUID, "s"],
  [constants.S_IRGRP, constants.S_IWGRP, constants.S_IXGRP, constants.S_ISGID, "s"],
  [constants.S_IROTH, constants.S_IWOTH, constants.S_IXOTH, constants.S_ISVTX, "t"],
] as const;

export function formatMode(mode: bigint, format?: "s" | "b" | "o" | "d" | "x" | "X"): string;
export function formatMode(mode: bigint, format: string): string | undefined;
export function formatMode(mode: bigint, format = "s"): string | undefined {
  return MODE_FORMATTERS.get(format)?.(Number(mode));
}

function formatSymbolicMode(mode: number): string {
  const typeChar = FILE_TYPE_CHARS.get(mode & constants.S_IFMT) ?? "?";
  return `${typeChar}${formatSymbolicPermissions(mode)}`;
}

function formatSymbolicPermissions(mode: number): string {
  let result = "";
  for (const [rb, wb, xb, sb, sc] of PERMISSION_GROUPS) {
    result += (mode & rb) !== 0 ? "r" : "-";
    result += (mode & wb) !== 0 ? "w" : "-";
    const hasX = (mode & xb) !== 0;
    if ((mode & sb) !== 0) {
      result += hasX ? sc : sc.toUpperCase();
    } else {
      result += hasX ? "x" : "-";
    }
  }
  return result;
}
