export type Position = "left" | "right";

export interface Config {
  readonly template: string;
  readonly position: Position;
  readonly priority: number;
}

export interface Stats {
  readonly path: string;
  readonly target?: string;
  readonly size?: number;
  readonly blocks?: number;
  readonly blksize?: number;
  readonly mode?: number;
  readonly uid?: number;
  readonly gid?: number;
  readonly dev?: bigint;
  readonly ino?: bigint;
  readonly nlink?: number;
  readonly atime?: number;
  readonly mtime?: number;
  readonly ctime?: number;
  readonly btime?: number;
}
