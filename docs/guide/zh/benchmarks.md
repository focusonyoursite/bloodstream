# 基准测试与方法

[文档](../../README.md) · [English](../en/benchmarks.md) | [Nederlands](../nl/benchmarks.md) | **简体中文**

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="../../assets/bench-compare-light.svg">
    <img alt="Bloodstream 基准测试对比" src="../../assets/bench-compare-dark.svg" width="960">
  </picture>
</p>

## 测试环境

- **平台：** Linux x86-64（WSL2）
- **编译器：** Blood `v0.0.22` + Clang `21.1.8`
- **负载：** 本地 loopback HTTP 服务，排除外部网络波动（Bloodstream Download Engine / `bdle`, [bdle.stream](https://bdle.stream)）

## 已验证结果

| 指标 | `bloodstream` | 中性基线 | 加速比 |
|---|---:|---:|---:|
| `--version` 冷启动（10 次中位数） | **1.5 ms** | `Python CLI baseline`: 216.0 ms | **144x** |
| `--help` 冷启动（10 次中位数） | **1.5 ms** | `Python CLI baseline`: 216.7 ms | **144x** |
| 50 MiB 本地 Range 下载（8 连接） | **101 ms (497.4 MiB/s)** | `Single-stream HTTP`: 989 ms (50.6 MiB/s) | **9.8x** |
| 32 分片 HLS，16 MiB（`-N 8`） | **228 ms (70.2 MiB/s)** | `Sequential HLS`: 1334 ms (12.0 MiB/s) | **5.9x** |
| 原生二进制体积 | **9.6 MiB** | 单一可执行文件 | - |
| 代码规模 | **20,248 Blood LOC (53 files)** | 纯 Blood 工作区 | - |

## 基线定义

- **`Python CLI baseline`：** 冷启动解释器并执行 `--version` 与 `--help`（10 次中位数）。
- **`Single-stream HTTP`：** 单连接顺序下载同一份 50 MiB 本地回环文件。
- **`Sequential HLS`：** 逐片顺序拉取同一份 32 分片（共 16 MiB）本地 M3U8 播放列表。

## 性能来源

- **零解释器预热：** `--version` 与 `--help` 在加载配置和 cookies 之前直接由原生代码返回。
- **有界并发：** `std.tasks` 在 `pkg/http` 连接池上并发调度 byte-range 分块（`.part-N`）与 HLS/DASH 分片。
- **进程内解压与 AES-128：** `gzip`/`deflate`/`br`/`zstd` 解压与 FIPS-197 AES-128-CBC 均在进程内完成，无需逐片派生子进程。

## 本地复现

```sh
python3 bench/run.py
```

在本地运行 `bloodstream serve` 时，浏览器中的分屏实验室也可通过 `POST http://127.0.0.1:7474/api/benchmark` 触发实时回环基准测试。

参数与回环服务说明见 `bench/README.md`。实际公网下载受远端限速、TLS 握手与宽带带宽影响；在高延迟或单连接限速源站上，并行 Range 与分片加速最为明显。
