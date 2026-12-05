# 3 个高潜力 Micro-SaaS 零成本上线与 Gumroad 变现指南

本目录下的 3 个产品均采用 **零外部依赖纯 Node.js + Vercel Serverless** 架构，不需要买服务器、不需要配数据库、不需要外币卡，全部直接复用你已开通的 **Gumroad** 收款账号！

---

## 一、本地一键试跑（无需 `npm install`）

```powershell
# 产品 1：Shopify 店铺僵尸代码体检器（http://localhost:3001）
node "G:\antigavity\日常工作\micro-saas-suite\1-shopify-ghost-code-auditor\server.js"

# 产品 2：Reddit & HN 买家热线索雷达（http://localhost:3002）
node "G:\antigavity\日常工作\micro-saas-suite\2-reddit-hn-buying-intent-radar\server.js"

# 产品 3：竞品定价与官网变动智能哨兵（http://localhost:3003）
node "G:\antigavity\日常工作\micro-saas-suite\3-competitor-pricing-sentinel\server.js"
```

---

## 二、\$0 免费全球部署上线（Vercel）

1. 用 GitHub 免费注册 [Vercel](https://vercel.com/)（完全免费，不绑卡）。
2. 在 PowerShell 安装 Vercel CLI 并逐个一键部署：

```powershell
npm.cmd install -g vercel
vercel login

# 分别进入 3 个目录执行 vercel --prod 即可获得全球 HTTPS 网址
Set-Location "G:\antigavity\日常工作\micro-saas-suite\1-shopify-ghost-code-auditor"; vercel --prod
Set-Location "G:\antigavity\日常工作\micro-saas-suite\2-reddit-hn-buying-intent-radar"; vercel --prod
Set-Location "G:\antigavity\日常工作\micro-saas-suite\3-competitor-pricing-sentinel"; vercel --prod
```

---

## 三、对接你已开通的 Gumroad 账号自动收美元

1. 在你已开通的 Gumroad 后台新建 3 个带 **License key** 的数字商品：
   - 商品 1：`Shopify Ghost-Code Cleanup Blueprint` — **\$29 一次性买断**
   - 商品 2：`Buying-Intent Lead Radar Lifetime` — **\$49 一次性买断**
   - 商品 3：`Competitor Pricing Sentinel Pro` — **\$19 / 月**
2. 把每个商品的 `Product ID` 填到 Vercel 项目环境变量 **`GUMROAD_PRODUCT_ID`** 中，并把前端页面里的购买链接替换成对应 Gumroad 商品链接，即刻实现 7×24 全自动收款解锁！
