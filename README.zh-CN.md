# File StatBar

[![VS Marketplace](https://vsmarketplacebadges.dev/version-short/dsyx.file-statbar.svg?style=flat-square)](https://marketplace.visualstudio.com/items?itemName=dsyx.file-statbar)
[![Open VSX](https://img.shields.io/open-vsx/v/dsyx/file-statbar?style=flat-square&label=Open%20VSX)](https://open-vsx.org/extension/dsyx/file-statbar)
[![Changelog](https://img.shields.io/badge/Changelog-blue?style=flat-square)](CHANGELOG.md)
[![GitHub Issues](https://img.shields.io/github/issues/dsyx/vscode-file-statbar?style=flat-square)](https://github.com/dsyx/vscode-file-statbar/issues)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

[English](README.md) | **简体中文**

一款轻量级的 VS Code 扩展：在状态栏中直观查看文件统计信息。

![File StatBar 预览](images/preview.png)

## 功能特性

- **广泛支持**：适用于文本文件、图片、二进制文件等各类文件。
- **可自定义状态栏**：实时显示当前活动文件的元数据。
- **悬停提示**：以等宽字体展示完整的文件元数据详情。

> **说明：**
>
> - 在非 POSIX 平台或文件系统上，`mode` 为模拟生成的值。
> - 符号链接显示的是链接本身的元数据（`lstat`），而非目标文件的元数据。
> - 不可用的字段将回退显示为 `-`。
> - 在悬停提示中，复合字段的格式为 `原始值 (易读表示)`。

## 设置

| 设置项                  | 类型               | 默认值                                      | 说明                                       |
| :---------------------- | :----------------- | :------------------------------------------ | :----------------------------------------- |
| `file-statbar.template` | `string`           | `"[ {mode} \| {size:iec} \| {mtime} (M) ]"` | 状态栏显示模板。                           |
| `file-statbar.position` | `"left"`/`"right"` | `"right"`                                   | 状态栏上的显示位置。                       |
| `file-statbar.priority` | `number`           | `1024`                                      | 状态栏优先级（数值越大，位置越靠近中间）。 |

### `file-statbar.template`

占位符使用 `{<field>}` 或 `{<field>:<modifier>}` 格式来显示文件属性并选择可选的输出修饰符。如需输出字面量花括号，请使用 `{{` 和 `}}` 进行转义。

#### 文件模式

| 占位符                  | 说明                            | 示例               |
| :---------------------- | :------------------------------ | :----------------- |
| `{mode}` / `{mode:s}`   | POSIX 符号模式                  | `-rw-r--r--`       |
| `{mode:b}`              | 16 位二进制模式位掩码           | `1000000110100100` |
| `{mode:o}`              | 6 位八进制模式位掩码            | `100644`           |
| `{mode:d}`              | 原始十进制模式整数              | `33188`            |
| `{mode:x}` / `{mode:X}` | 4 位十六进制模式（小写 / 大写） | `81a4` / `81A4`    |

#### 文件大小

| 占位符                    | 说明                                                                                                        | 示例       |
| :------------------------ | :---------------------------------------------------------------------------------------------------------- | :--------- |
| `{size}` / `{size:bytes}` | 原始字节数                                                                                                  | `1178 B`   |
| `{size:si}`               | SI（International System of Units，国际单位制）十进制单位（以 1000 为基数：kB、MB、GB）                     | `1.18 kB`  |
| `{size:iec}`              | IEC（International Electrotechnical Commission，国际电工委员会）二进制单位（以 1024 为基数：KiB、MiB、GiB） | `1.15 KiB` |

#### 时间戳

| 占位符    | 说明             |
| :-------- | :--------------- |
| `{atime}` | 最后访问时间     |
| `{mtime}` | 最后内容修改时间 |
| `{ctime}` | 最后状态变更时间 |
| `{btime}` | 文件创建时间     |

通过 `:<modifier>` 支持以下修饰符（默认：`datetime`）：

| 修饰符            | 说明                                                | 示例                         |
| :---------------- | :-------------------------------------------------- | :--------------------------- |
| `iso-8601`        | ISO 8601 扩展本地日期时间（含 `±HH:MM` 时区偏移）   | `2026-11-05T14:30:45+08:00`  |
| `iso-utc`         | ISO 8601 扩展 UTC 日期时间（以 `Z` 结尾）           | `2026-11-05T06:30:45Z`       |
| `datetime`        | 本地日期时间（`YYYY-MM-DD HH:MM:SS`，不含时区偏移） | `2026-11-05 14:30:45`        |
| `datetime-offset` | 本地日期时间（含 `±HH:MM` 时区偏移）                | `2026-11-05 14:30:45 +08:00` |
| `date`            | 本地日期（`YYYY-MM-DD`）                            | `2026-11-05`                 |
| `time`            | 本地 24 小时制时间（`HH:MM:SS`）                    | `14:30:45`                   |

## 命令

所有命令均可通过命令面板（`Ctrl+Shift+P` / `Cmd+Shift+P`）执行：

- `File StatBar: Refresh`（`file-statbar.refresh`）：手动刷新当前活动编辑器的文件统计信息。
