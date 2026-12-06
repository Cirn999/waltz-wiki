# 评分表与宝塔同步

入口：**钢舞姬 → 评分表**。头像使用档案库方形头像，点击直接打开同一套钢舞姬详细信息。车名、人名及头像读取当前游戏档案；BWIKI 原称只用于同步映射。

内置评分快照为 2026-12-02 的 BWIKI 版本 8827，PVE 116 个排名、PVP 82 个排名、142 位不同角色。前期独立预览保留在 `previews/rating-table`。

## 维护入口

在评分表底部，**四秒内连续点击五次“资料整理：日期”**，展开“评分表维护”，然后点击“同步最新评分”。正常浏览时不显示维护按钮。服务器仍校验维护口令，隐藏入口不是鉴权。

本地 `localhost` / `127.0.0.1` 预览直接读取 BWIKI 公共 API，更新保存在当前浏览器。宝塔域名版通过下面的 PHP 接口保存公共 JSON。普通访客只读取本站 JSON，不会自动触发 BWIKI 同步。

## 宝塔静态网页部署

HTML、JS、CSS、图片仍按档案库原来的静态构建方式上传。额外需要：

1. 在宝塔为该站点启用 **PHP 7.4+**，确保 PHP 的 **cURL、DOM** 扩展可用。Nginx 的 `.php` 请求须交给 PHP 处理；不能把 PHP 文件当普通静态文件返回。
2. 将构建产物中的 `rating-sync.php` 放在与 `index.html` 同级的位置。静态构建会自动复制 `public/rating-sync.php`。
3. 将 `rating-sync-config.example.php` 复制到**网站根目录外的上一层**，改名为 `rating-sync-config.php`。例如网页为 `/www/wwwroot/archive/site/index.html`，配置应为 `/www/wwwroot/archive/rating-sync-config.php`。用 PHP 的 `password_hash` 生成维护口令哈希并填入配置；不要把真实口令写进前端。也可通过服务端环境变量 `RATING_SYNC_PASSWORD_HASH` 配置。
4. 确保 PHP 运行用户可以写入网页目录下的 `data` 文件夹。同步只会写入 `data/rating-table-live.json`，不要给整个网站开放所有人写入权限。
5. 若另配了 CSP，前端本地同步需要允许连接 `https://wiki.biligame.com`；宝塔共享模式前端只连接本站，PHP 服务端需能访问该域名。

口令哈希生成示例（请换成自己的口令，不要在公开文档中填写真实口令）：

```sh
php -r "echo password_hash('your-maintenance-password', PASSWORD_DEFAULT), PHP_EOL;"
```

同步过程分为“准备 → 全部角色映射校验 → 提交”。PHP 从固定 BWIKI API 获取评分页，提交时重新读取已校验的原站版本，写入临时文件后原子替换公共 JSON；较旧的并发版本不能覆盖新版。原站读取、结构校验、角色映射或服务器写入失败时保留当前数据。若原站新增了本地档案未收录的角色，先更新档案数据，再同步评分表。

保存成功后，其他访客**刷新或重新进入评分表**即可读取新版，已经打开的页面不会被强制刷新。读取公共 JSON 使用禁用缓存及时间参数；如服务器配置了强制缓存，请为 `data/rating-table-live.json` 取消缓存。

日后覆盖上传新静态构建时，应保留服务器的 `data/rating-table-live.json` 和根目录外的配置，避免覆盖维护后的评分。不同域名或子目录各自维护一份公共 JSON；不需要 Node、数据库或第三方代理。

包内提供同版本初始公共 JSON，首次解压即可浏览。GitHub Pages 只托管静态文件，不执行 PHP；在那里可以查看随 Git 提交发布的评分，但全站手动同步需要部署到启用 PHP 的宝塔站点。
