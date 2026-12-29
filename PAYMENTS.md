# AM08 卡密与只读 USDT 收款

## 无钱包用户

用户登录后直接进入 /#redeem。财务在 /admin/#admin/payments 选择商品、数量和有效期，保存仅展示一次的编号与卡密清单。后台只保留卡密摘要和后六位。核对外部收款后按对应编号录入唯一收款流水号并激活，交付卡密。请勿将卡密放在 URL 或日志中。

发卡时固定商品价格、周期及积分。卡密对应已预付的完整商品，不再叠加商城优惠。激活不创建消费订单，首次兑换时按发卡面值记入经营统计并发放权益。外部收款时间与兑换时间可能不同，现金对账请按外部流水号核对。未售卡可作废。邀请码仍独立运行。

## USDT

服务随 server.mjs 启动。没有地址时只显示待配置。仅在服务端环境配置已确认归属的主网公开收款地址，使用逗号分隔，重启后查看财务页可分配数。无需助记词或签名密钥。

- USDT_TRON_ADDRESSES 和 USDT_ETHEREUM_ADDRESSES 分别对应两条链。
- USDT_TRON_RPC 和 USDT_ETHEREUM_RPC 可覆盖默认 HTTPS 节点。TRONGRID_API_KEY 可选。使用受信任的主网节点，当前实现信任单一节点回执。
- 地址池每个地址仅分配给一张订单。取消和超时也不复用。尚有未结交易时须保留对应地址配置。需提前准备足够的地址并监控余量。
- 仅支持 USD 商品。按折后 USD 数值等额收 USDT，精确至 6 位最小单位。用户须在 30 分钟内按单笔指定金额转账并提交 TXID。系统不会扫描未提交 TXID 的钱包流水。
- 服务核验代币合约、目标地址、金额和区块时间。Ethereum 等待 finalized，TRON 使用 solidity 节点。未确认回执每 30 秒轮询，超过订单时限后最多继续自动查 24 小时。错误金额、延迟到账或无法确认的交易需按订单及链上记录人工核对，避免重复付款。
- 无签名、归集、退款转账或提现功能。首次真实收款前用自有地址验证两条链的入账、确认及核对流程。

参考 [Tether 合约清单](https://tether.to/en/supported-protocols/)、[Ethereum JSON-RPC](https://ethereum.org/en/developers/docs/apis/json-rpc/)、[TRON 回执](https://developers.tron.network/reference/gettransactioninfobyid)。
