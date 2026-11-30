---

tags: 漏洞简易上报
usage: 简易漏洞上报; 基本信息、漏洞介绍、漏洞复现、英文上报镜像
version: v0.2.0
changelog:
  - v0.2.0: 基本信息对齐字段集与双版本 CVSS；新增复现材料小节（可选）；新增英文上报镜像章
  - v0.1.0: init

---

# [简易上报] 项目名 漏洞名

## 一、基本信息

| Item             | Details                                          |
|------------------|--------------------------------------------------|
| NickName         | TODO: vuln-nickname                              |
| Project          | TODO: [org/repo](https://github.com/org/repo)    |
| Introduce Date   | TODO: 1970-01-01                                 |
| Discovery Date   | TODO: 1970-01-01                                 |
| Affect Version   | TODO: 比较符区间，如 `>= vX.Y.Z`                  |
| Introduce Commit | TODO: [`sha`](https://github.com/org/repo/commit/sha)（PR #XXX，首见 vX.Y.Z） |
| CVSS 3.1         | TODO: 0.0 CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N |
| CVSS 4.0         | TODO: 0.0 CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:H/VI:H/VA:N/SC:N/SI:N/SA:N |
| Reporter         | TODO: [name (github-id: username)](https://github.com/username) |

## 二、漏洞介绍

### 1. 漏洞描述

TODO: 一段话描述漏洞——什么组件的什么方法/数据流存在什么缺陷，该缺陷使什么安全机制失效，攻击者如何利用，影响什么版本。

### 2. 影响

#### 2.1 范围

* 受影响版本：TODO: 比较符区间，如 `>= vX.Y.Z`。
* 受影响组件：TODO: 哪些功能/路径受影响。

#### 2.2 危害

攻击前提：TODO: 所需权限、触发条件、是否需要额外权限。

危害（条目式，或用"危害 | 机制 | 效果"三列表）：

1. **TODO: 危害类别 1**：TODO: 描述。
2. **TODO: 危害类别 2**：TODO: 描述。

#### 2.3 CVSS

**CVSS 4.0**

`TODO: 分数` CVSS:4.0/AV:?/AC:?/AT:?/PR:?/UI:?/VC:?/VI:?/VA:?/SC:?/SI:?/SA:?

| 维度 | 值 | 理由 |
|---|---|---|
| AV | TODO | TODO |
| AC | TODO | TODO |
| AT | TODO | TODO |
| PR | TODO | TODO |
| UI | TODO | TODO |
| VC | TODO | TODO |
| VI | TODO | TODO |
| VA | TODO | TODO |
| SC/SI/SA | TODO | TODO |

**CVSS 3.1**

`TODO: 分数` CVSS:3.1/AV:?/AC:?/PR:?/UI:?/S:?/C:?/I:?/A:?

| 维度 | 值 | 理由 |
|---|---|---|
| AV | TODO | TODO |
| AC | TODO | TODO |
| PR | TODO | TODO |
| UI | TODO | TODO |
| S | TODO | TODO |
| C | TODO | TODO |
| I | TODO | TODO |
| A | TODO | TODO |

## 三、漏洞复现

> 本章必填。「复现材料」小节可选；填写时材料全文内嵌，复现步骤引用的每个文件都能在本节找到。

### 1. 复现环境

TODO: 环境标识（如 dqd 环境链接）

```shell
$ TODO: 环境启动命令
$ TODO: 环境接入命令
```

环境信息：

```shell
TODO: 环境版本信息
```

复现参数（按目标形态增减字段）：

| 项 | 值 |
|---|---|
| 目标版本 | TODO |
| 攻击者身份 | TODO: 账号 / ServiceAccount |
| 触发载荷 | TODO |

### 2. 复现材料（可选）

TODO: 交付触发与验证漏洞的全部文件；填写时每个文件完整源码内嵌正文、配一句话定位，复现步骤引用的每个文件名都在本节出现。

```text
TODO: 材料目录树，每个文件一句话定位
```

`TODO: 文件名`

```yaml
TODO: 文件全文
```

### 3. 复现步骤

**步骤 1：TODO: 步骤名称**

TODO: 步骤意图——最小反例还是真实场景；实验组与对照组如何设计（对照组不可省）。

```text
TODO: 命令与实际输出成对；关键命令给出退出码（echo $?）
```

**步骤 2：TODO: 步骤名称**

（按需重复上述骨架）

最后给出机读判定与退出码：

```text
TODO: RESULT: VULNERABLE / NOT VULNERABLE，并 echo $?
```

### 4. 复现结果

TODO: 总结性段落——本次测试证明了什么；输出原文已在步骤内联，此处不重复贴日志。

| # | 确认项 | 证据 |
|---|---|---|
| TODO | TODO | TODO |

## 四、漏洞报告

> 对外提交用英文版，与中文各章逐节镜像
