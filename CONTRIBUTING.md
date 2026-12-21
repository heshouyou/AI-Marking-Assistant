# 贡献指南

AI 批改助手的开发在 [GitHub 仓库](https://github.com/heshouyou/AI-Marking-Assistant) 进行。先创建 Issue，再创建实施分支，PR 使用 `Closes #N` 关联 Issue，代码贡献以 `dev` 为目标分支。

## 分支与发布渠道

```
feature/* ──PR──▶ dev ──PR──▶ preview ──PR──▶ stable
                  开发版        预览版        稳定版
```

- `dev`：功能与修复的合入目标
- `preview`：dev 验证通过后合入，供预览用户灰度验证
- `stable`：预览稳定后合入，合入即发布稳定版；已开启分支保护，只能通过 PR 合并
- 分支同步 PR 使用 **Create a merge commit**，不要 squash

## 报告问题

发现 Bug 或有功能建议，请到 [GitHub Issues](https://github.com/heshouyou/AI-Marking-Assistant/issues) 提交，提交前请：

1. 先搜索是否已有相同问题
2. 尽量提供完整信息：
   - 脚本版本号（设置面板顶部可查看）
   - 阅卷平台名称和网址
   - 浏览器类型和版本
   - 从篡改猴菜单或助手的「关于」页选择「导出诊断包」，选中出问题的时间段后可将 ZIP 附在 Issue 中
3. 使用对应的 Issue 模板填写

## 新平台适配需求

如果你希望支持新的阅卷平台：

1. 在仓库提交新平台适配 Issue，说明场景、平台入口与预期行为
2. 如果你能提供测试账号，适配速度会快很多
3. 如果你有开发能力，也可以参考下方适配器开发流程自行开发后提交 PR

## 提交代码

### 开发新适配器

1. 创建 Issue，并从 `dev` 创建 `fix/问题号-简述` 或 `feat/问题号-简述` 分支
2. 参考 `src/adapters/wuyuetong/`（传统 jQuery 页面）或 `src/adapters/keewing/`（现代框架页面）作为实现模板
3. 添加适配器代码，并在构建配置中登记平台入口
4. 本地执行 `npm run build` 确认构建通过，`npm test` 确认测试通过
5. 提交 Pull Request，说明适配的平台、技术栈和测试情况

### 修改核心功能

1. 创建 Issue，再从 `dev` 创建实施分支
2. 修改代码后确保 `npm run build` 与 `npm test` 通过
3. 提交 Pull Request，说明改动内容和动机

涉及答卷校验、填分、提交、判分等数据安全路径时，规则见 [CLAUDE.md](./CLAUDE.md)，PR 中说明语义影响与验证方式。

### 测试与验收

- 单元测试：`npm test`
- 构建：`npm run build -- --channel=dev`
- 浏览器验收（可选，用于适配器与界面改动）：`npm run verify:browser`

涉及批改行为时，建议使用脱敏答卷检查识别、评分和异常后的暂停行为，并在 PR 中记录验证结果。不要提交包含学生真实信息、答题卡截图等隐私内容。

## 改进文档

README 与 `docs/` 随代码一起维护：

- 提交文档修正 PR，补充截图、示例、常见问题
- 文档改动后检查目录、链接与受影响页面的实际显示

## 行为准则

- 尊重他人，理性讨论
- Issue 和 PR 描述尽量清晰、具体
- 不要提交包含学生真实信息、答题卡截图等隐私内容

## 许可证

贡献的代码将遵循本项目的 [GPL-3.0 许可证](LICENSE)。
