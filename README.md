# Waltz Wiki · 钢舞姬战术档案库

《钢铁华尔兹》资料查询与配装辅助网页，收录钢舞姬、装备、科技、研发、关卡、剧情、任务和地形等资料。

接手开发请先阅读 [开发交接文档](HANDOFF.md)，其中包含当前架构、功能约定、数据重建依赖、校验方法、发布流程和已知限制。

## 在线访问

[打开钢舞姬战术档案库](https://cirn999.github.io/waltz-wiki/)

网站使用 GitHub Pages 免费静态托管，不需要运行个人服务器。推送更新到 `main` 后，GitHub Actions 会自动校验、构建并发布；也可在 Actions 中手动运行 `Publish archive to GitHub Pages`。只有 `dist/client` 静态网页会部署，不包含 APK、原始游戏文件或发布压缩包。

“钢舞姬 → 评分表”提供 PVE／PVP 玩家推荐分档，使用游戏当前名称和共用方形头像，点击头像进入完整档案。宝塔版可通过隐藏维护入口和口令同步全站公共评分；GitHub Pages 不执行 PHP，显示随 Git 提交发布的评分快照。配置与使用方法见 [评分表与宝塔同步](steel-maiden-browser/docs/rating-table.md)。

Pages 专用构建使用 `/waltz-wiki` 路径前缀，并且只调整构建产物里的素材与数据链接，不修改源数据。可本地验证：

```sh
cd steel-maiden-browser
npm ci
npm run build:pages
npm run verify:pages
```

`npm run audit:pages` 会启动只支持 `/waltz-wiki/` 的临时服务器，检查各模块、筛选器、详情页、素材请求及手机尺寸刷新（需先运行 `npx playwright install chromium --only-shell`）。发布工作流也会运行这些检查。

本地启动器/离线版继续使用下面的普通构建命令，不要使用 Pages 产物。

## 本地运行

需要 Node.js 22.13 或更新版本（建议 Node.js 24）。网页所需的整理后数据及图片已随仓库提供，运行和构建无需 APK，也无需先执行数据提取脚本。

```sh
cd steel-maiden-browser
npm ci
npm run dev
```

在浏览器中打开终端显示的本地地址。构建静态网页：

```sh
npm run build
```

构建产物不纳入 Git 仓库。

## 目录

- `steel-maiden-browser/app/`：网页界面、查询、筛选及计算逻辑。
- `steel-maiden-browser/public/data/`：档案库使用的整理后 JSON 数据。
- `steel-maiden-browser/public/art/`：网页展示所需的图片、图标和立绘。
- `steel-maiden-browser/scripts/`：资源整理脚本与校验脚本。
- `steel-maiden-browser/docs/`：功能说明、数据来源及已确认的实现规则。
- `analysis_apk/tools/`：与档案库相关的数据生成器及其依赖源码，不包含游戏原文件。

## 数据维护与校验

常规界面开发直接使用仓库中的现成数据。`prepare:*`、`sync:archive` 及部分 `verify:*` 命令用于维护者从本地游戏资源重新生成或核对数据，依赖未公开附带的客户端配置和中间分析结果，不能在刚克隆的仓库中直接运行。

下列检查不需要游戏原文件：

```sh
cd steel-maiden-browser
npx tsc --noEmit
npm run verify:atlas-team
npm run verify:technology-paths
npm run verify:loadout-research
```

浏览器回归脚本还需要 Playwright 浏览器及正在运行的本地网页，部分历史检查脚本使用 Windows 环境路径。

配装模拟的科技设置包含各期等级与“已研发工艺”。工艺节点研发也会提供永久面板加成，需要按游戏实际进度勾选；配置跨车辆共享。PLZ05 实机核对和字段来源见 [原生配装核验](steel-maiden-browser/docs/loadout-native-audit.md)。

科技卡片显示全局等级总和，同站点标签页之间同步。科技区域右下角的“一键满级”会升满所有科技分期并点亮全部工艺节点。

属性表支持按指挥官等级模拟培养上限，并统一选择战术；采用默认工艺、空装备、0 强殖，默认主炮计入科技加成，原车辆等级切换仍独立生效。输入留空恢复基础属性，设置与配装模拟独立。详见 [指挥官等级上限模拟](steel-maiden-browser/docs/commander-simulation.md)。

## 收录范围

本仓库只收录档案库源码、说明文档及网页所需的整理后数据与素材。不包含 APK、原始解包目录、游戏客户端原文件、发布压缩包、原生可执行程序、依赖目录、构建缓存、设备日志、账号凭据或旧工作区 Git 历史。

游戏名称、角色、图片、台词及相关素材的权利归各自权利人所有；仓库公开不表示这些游戏素材被重新授予开源许可。静态资料可能与正式服、活动开放状态或后续版本存在差异，以游戏内实际表现为准。
