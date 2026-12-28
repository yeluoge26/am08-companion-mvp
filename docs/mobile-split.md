# Mobile delivery and Cloudflare verification

Compared 14beb05 and cacc039. Subsequent fixes address the separate admin login script and its labels. All measurements in milliseconds. Five samples per browser case, with cold contexts for direct opens. Navigation samples follow home → profile → guest in one tab.

## Chrome through Vietnam egress to production

The public square was tested at 4 Mbps down, 1 Mbps up, 150 ms additional latency, 390 × 844, DPR 2, 2× CPU slowdown. Ready means visible portraits decoded and two frames elapsed. The first run transferred 210 KiB before and 133 KiB after through that point.

| Version | Samples | Median |
|---|---|---:|
| Before | 1060, 1091, 1061, 1009, 1087 | 1061 |
| After | 874, 941, 844, 808, 823 | 844 |

## Local regional simulations

Same isolated test fixture, device, delays and readiness checks as [the baseline](regional-4g.md). The regional profiles use fixed CDP delays. Chat requires the message history and enabled composer. These samples exclude AI inference.

| Language | Delay | Route | Version | Samples | Median |
|---|---:|---|---|---|---:|
| ja-JP | 352 | home | Before | 1392, 1373, 1344, 1378, 1361 | 1373 |
| ja-JP | 352 | home | After | 1340, 1230, 1252, 1263, 1234 | 1252 |
| ja-JP | 352 | profile | Before | 1356, 1342, 1305, 1327, 1343 | 1342 |
| ja-JP | 352 | profile | After | 1237, 1220, 1235, 1243, 1207 | 1235 |
| ja-JP | 352 | guest | Before | 1239, 1264, 1273, 1256, 1254 | 1256 |
| ja-JP | 352 | guest | After | 1138, 1130, 1129, 1139, 1114 | 1130 |
| ja-JP | 352 | nav-profile | Before | 942, 947, 964, 964, 964 | 964 |
| ja-JP | 352 | nav-profile | After | 852, 864, 880, 877, 869 | 869 |
| ja-JP | 352 | nav-guest | Before | 747, 731, 731, 717, 715 | 731 |
| ja-JP | 352 | nav-guest | After | 481, 482, 482, 498, 481 | 482 |
| ko-KR | 331 | home | Before | 1291, 1304, 1286, 1287, 1296 | 1291 |
| ko-KR | 331 | home | After | 1253, 1174, 1184, 1142, 1162 | 1174 |
| ko-KR | 331 | profile | Before | 1220, 1272, 1226, 1240, 1226 | 1226 |
| ko-KR | 331 | profile | After | 1140, 1133, 1139, 1112, 1158 | 1139 |
| ko-KR | 331 | guest | Before | 1206, 1189, 1208, 1203, 1225 | 1206 |
| ko-KR | 331 | guest | After | 1070, 1082, 1103, 1065, 1056 | 1070 |
| ko-KR | 331 | nav-profile | Before | 894, 897, 897, 914, 862 | 897 |
| ko-KR | 331 | nav-profile | After | 733, 797, 797, 797, 794 | 797 |
| ko-KR | 331 | nav-guest | Before | 732, 732, 732, 698, 715 | 732 |
| ko-KR | 331 | nav-guest | After | 448, 464, 449, 465, 463 | 463 |
| vi-VN | 460 | home | Before | 1656, 1638, 1663, 1597, 1629 | 1638 |
| vi-VN | 460 | home | After | 1507, 1426, 1400, 1433, 1420 | 1426 |
| vi-VN | 460 | profile | Before | 1553, 1568, 1576, 1559, 1543 | 1559 |
| vi-VN | 460 | profile | After | 1405, 1426, 1409, 1408, 1392 | 1408 |
| vi-VN | 460 | guest | Before | 1470, 1446, 1497, 1474, 1457 | 1470 |
| vi-VN | 460 | guest | After | 1339, 1345, 1365, 1347, 1333 | 1345 |
| vi-VN | 460 | nav-profile | Before | 1078, 1062, 1047, 1097, 1064 | 1064 |
| vi-VN | 460 | nav-profile | After | 650, 741, 730, 747, 728 | 730 |
| vi-VN | 460 | nav-guest | Before | 948, 983, 965, 931, 948 | 948 |
| vi-VN | 460 | nav-guest | After | 598, 599, 599, 583, 581 | 598 |

## Globalping HTTPS samples

One public GET per row, default entry script or first small portrait. Treat as cache diagnostics only.

| Stage | Region | Resource | Edge | Cache | Total |
|---|---|---|---|---|---:|
| pre-split | JP | main | NRT | HIT | 51 |
| pre-split | KR | main | ICN | HIT | 144 |
| pre-split | VN | main | SIN | HIT | 235 |
| pre-split | JP | image | NRT | REVALIDATED | 142 |
| pre-split | KR | image | ICN | REVALIDATED | 241 |
| pre-split | VN | image | SIN | HIT | 217 |
| post-split | JP | image | NRT | REVALIDATED | 322 |
| post-split | KR | image | ICN | REVALIDATED | 468 |
| post-split | VN | image | SIN | HIT | 224 |
| post-split | JP | main | NRT | MISS | 342 |
| post-split | KR | main | ICN | MISS | 594 |
| post-split | VN | main | SIN | MISS | 434 |
| post-warm | JP | main | NRT | HIT | 44 |
| post-warm | KR | main | ICN | HIT | 31 |
| post-warm | VN | main | SIN | HIT | 215 |

## Operations

The systemd timer am08-square-warm.timer invokes the warming service every 61 seconds. It requests both public sizes of the first four cards through the production hostname. Only edges reached from that host are warmed. New servers need both unit files from scripts installed under /etc/systemd/system, followed by systemctl daemon-reload and systemctl enable --now am08-square-warm.timer.

Set CF_ZONE_ID and CF_API_TOKEN in the existing server environment file /etc/candy-mvp.env and restart candy-mvp to enable purges. Scope the token to Cache Purge for am08.one. Never put it in Git. The queue captures old thumbnail paths transactionally and retries failed purges. Records age out after 120 seconds. Without credentials, the edge TTL remains 60 seconds. Verify production purge on a disposable public test character by warming both sizes, withdrawing the card, and checking that both return 404 before TTL expiry.
