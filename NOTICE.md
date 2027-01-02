# 来源与修改通知

智能批改小帮手（AI-Marking-Assistant）是基于上游开源项目 AI-Marker-Suite 修改、发布的衍生作品，不是由本项目独立从零编写的作品。

## 上游项目与署名

- 原项目名称：AI-Marker-Suite / AI 批改助手。
- 上游仓库：https://github.com/five-plus-one/AI-Marker-Suite
- 原作者：Five Plus One（5plus1）及上游贡献者。
- 上游交互界面署名：AI 批改助手 © Five Plus One。
- 上游源代码的著作权及相关权利归 Five Plus One 和相应上游贡献者所有。本项目产品名称、品牌和服务入口的变化不改变这些权利，也不表示上游作者对本衍生项目的认可或担保。

## 本项目的修改

- 本项目维护者：heshouyou 及本项目贡献者。
- 来源导入及首次修改日期：2026-12-20。
- 本通知更新日期：2027-01-02。
- 主要修改包括：以智能批改小帮手作为产品名称，接入 SuperSpeed 的账号、模型、云端方案与更新服务，调整服务配置、账号连接、用户文档和法律声明的展示。具体修改以本仓库提交历史为准。

本项目提交历史：https://github.com/heshouyou/AI-Marking-Assistant/commits/master

## 许可和对应源码

上游及本项目的修改作品均采用 GNU General Public License version 3（GPL-3.0）。完整协议见本仓库的 LICENSE，任何接收本作品的人都可以依据该协议使用、复制、修改与再分发；不得移除 GPL-3.0 授予他人的权利。

- 协议原文：https://www.gnu.org/licenses/gpl-3.0.html
- 本项目许可证：https://github.com/heshouyou/AI-Marking-Assistant/blob/master/LICENSE
- 完整对应源码（首选修改形式）及构建脚本：https://github.com/heshouyou/AI-Marking-Assistant
- 获取源码：git clone https://github.com/heshouyou/AI-Marking-Assistant.git
- 构建对应用户脚本：npm install && npm run build -- --channel=stable

生成用户脚本时，源码目录中的 LICENSE、THIRD_PARTY_NOTICES.md 与上游修改说明会随脚本一同保留。安装或提供二进制、压缩或打包脚本时，应继续提供完整对应源码、GPL-3.0 许可及第三方许可，不得仅提供不可修改的成品或仅提供上游源代码。

内联第三方组件的独立许可、版权和免责声明见 THIRD_PARTY_NOTICES.md。SuperSpeed 的服务条款、模型费用和阅卷平台规则与 GPL-3.0 是不同事项，不能以这些条款限制他人对本开源源代码依法享有的 GPL-3.0 权利。
