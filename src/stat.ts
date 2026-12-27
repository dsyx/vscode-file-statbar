import * as fs from "node:fs/promises";
import * as vscode from "vscode";
import * as constants from "./constants.ts";
import type { Stats } from "./types.ts";

const WINDOWS_DRIVE_PATTERN = /^[a-z](?=:)/;

export async function stat(
  uri: vscode.Uri,
  logger?: vscode.LogOutputChannel,
  platform: NodeJS.Platform = process.platform,
): Promise<Stats | undefined> {
  return uri.scheme === "file" ? statLocal(uri, logger, platform) : statVirtual(uri, logger);
}

async function statLocal(
  uri: vscode.Uri,
  logger: vscode.LogOutputChannel | undefined,
  platform: NodeJS.Platform,
): Promise<Stats | undefined> {
  const { fsPath } = uri;

  try {
    const stats = await fs.lstat(fsPath, { bigint: true });
    let target: string | undefined;

    if (stats.isSymbolicLink()) {
      try {
        target = await fs.readlink(fsPath);
      } catch (err) {
        logger?.debug(`readlink: ${fsPath}: ${String(err)}`);
      }
    }

    return {
      path: resolveLocalPath(uri, platform),
      target,
      size: Number(stats.size),
      blocks: Number(stats.blocks),
      blksize: Number(stats.blksize),
      mode: Number(stats.mode),
      uid: platform === "win32" ? undefined : Number(stats.uid),
      gid: platform === "win32" ? undefined : Number(stats.gid),
      dev: stats.dev,
      ino: stats.ino,
      nlink: Number(stats.nlink),
      atime: Number(stats.atimeMs),
      mtime: Number(stats.mtimeMs),
      ctime: Number(stats.ctimeMs),
      btime: stats.birthtimeMs !== 0n ? Number(stats.birthtimeMs) : undefined,
    };
  } catch (err) {
    logger?.debug(`stat: ${fsPath}: ${String(err)}`);
    return undefined;
  }
}

async function statVirtual(uri: vscode.Uri, logger: vscode.LogOutputChannel | undefined): Promise<Stats | undefined> {
  try {
    const stats = await vscode.workspace.fs.stat(uri);
    // `workspace.fs.stat()` does not inject `FilePermission.Readonly` when a readonly provider omits `permissions`.
    const isReadonly =
      ((stats.permissions ?? 0) & vscode.FilePermission.Readonly) !== 0 ||
      vscode.workspace.fs.isWritableFileSystem(uri.scheme) === false;

    let mode: number | undefined;
    if ((stats.type & vscode.FileType.SymbolicLink) !== 0) {
      mode = constants.S_IFLNK | constants.S_IRWXU;
    } else if ((stats.type & vscode.FileType.Directory) !== 0) {
      mode = constants.S_IFDIR | constants.S_IRUSR | (isReadonly ? 0 : constants.S_IWUSR) | constants.S_IXUSR;
    } else if ((stats.type & vscode.FileType.File) !== 0) {
      mode = constants.S_IFREG | constants.S_IRUSR | (isReadonly ? 0 : constants.S_IWUSR);
    }

    return {
      path: vscode.workspace.getWorkspaceFolder(uri) ? vscode.workspace.asRelativePath(uri) : uri.path,
      size: stats.size,
      mode,
      mtime: stats.mtime > 0 ? stats.mtime : undefined,
      btime: stats.ctime > 0 ? stats.ctime : undefined,
    };
  } catch (err) {
    logger?.debug(`stat: ${uri.toString()}: ${String(err)}`);
    return undefined;
  }
}

function resolveLocalPath(uri: vscode.Uri, platform: NodeJS.Platform): string {
  if (vscode.workspace.getWorkspaceFolder(uri)) {
    const relativePath = vscode.workspace.asRelativePath(uri);
    return platform === "win32" ? relativePath.replaceAll("/", "\\") : relativePath;
  }
  return platform === "win32" ? uri.fsPath.replace(WINDOWS_DRIVE_PATTERN, (drive) => drive.toUpperCase()) : uri.fsPath;
}
