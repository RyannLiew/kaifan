# 开饭

一个纯静态的美食决策网站，可直接部署到 GitHub Pages。

## 发布到 GitHub Pages

1. 在 GitHub 创建一个公开仓库，例如 `kaifan`。
2. 将本目录所有文件上传或推送到仓库的 `main` 分支。
3. 打开仓库 **Settings → Pages**。
4. 在 **Build and deployment** 中选择 **Deploy from a branch**，分支选择 `main`，目录选择 `/(root)`，保存。
5. 发布地址通常为：`https://<你的用户名>.github.io/kaifan/`。

`.nojekyll` 已包含在项目中，GitHub Pages 会直接提供静态 HTML、CSS 和 JavaScript 文件。
