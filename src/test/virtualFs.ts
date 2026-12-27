import * as vscode from "vscode";

export function registerVirtualFs(
  scheme: string,
  entries: ReadonlyMap<string, vscode.FileStat>,
  options?: { readonly isReadonly?: boolean },
): vscode.Disposable {
  const emitter = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  const provider: vscode.FileSystemProvider = {
    onDidChangeFile: emitter.event,
    watch: () => new vscode.Disposable(() => {}),
    stat: (uri) => {
      const entry = entries.get(uri.path);
      if (!entry) {
        throw vscode.FileSystemError.FileNotFound(uri);
      }
      return entry;
    },
    readDirectory: () => [],
    createDirectory: () => {},
    readFile: (uri) => {
      if (!entries.has(uri.path)) {
        throw vscode.FileSystemError.FileNotFound(uri);
      }
      return new Uint8Array();
    },
    writeFile: () => {},
    delete: () => {},
    rename: () => {},
  };

  const registration = vscode.workspace.registerFileSystemProvider(scheme, provider, options);
  return vscode.Disposable.from(registration, emitter);
}
