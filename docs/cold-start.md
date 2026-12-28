# AM08 cold startup and invalidation verification

The public site ran c2f38b9 before this change and a105554 after it. Values in milliseconds. Five measurements per case. The sample is too small to estimate tail percentiles.

## Production square

Chrome with Vietnam egress, vi-VN, 150 ms added latency, 4 Mbps down, 1 Mbps up, CPU 2× slower, viewport 390 × 844 at DPR 2. Each open used a new context and waited for visible images to decode and two animation frames. The navigation response now includes inline code and styles, so resource-only counts omit most of the payload.

| Version | Samples | Median |
|---|---|---:|
| before | 950, 916, 809, 885, 826 | 885 |
| after | 764, 714, 659, 879, 682 | 714 |

## Regional simulations

Same fixture, Chrome and [fixed latency model](regional-4g.md) as the previous test. Each previous sample is from the [prior delivery benchmark](mobile-split.md). No fresh regional carrier measurements were available. Chat means stored messages and an enabled composer.

| Locale | Delay | Route | Version | Samples | Median |
|---|---:|---|---|---|---:|
| ja-JP | 352 | home | Before | 1340, 1230, 1252, 1263, 1234 | 1252 |
| ja-JP | 352 | home | After | 976, 893, 894, 888, 903 | 894 |
| ja-JP | 352 | profile | Before | 1237, 1220, 1235, 1243, 1207 | 1235 |
| ja-JP | 352 | profile | After | 996, 1023, 973, 1023, 980 | 996 |
| ja-JP | 352 | guest | Before | 1138, 1130, 1129, 1139, 1114 | 1130 |
| ja-JP | 352 | guest | After | 960, 959, 952, 921, 956 | 956 |
| ko-KR | 331 | home | Before | 1253, 1174, 1184, 1142, 1162 | 1174 |
| ko-KR | 331 | home | After | 899, 859, 858, 866, 868 | 866 |
| ko-KR | 331 | profile | Before | 1140, 1133, 1139, 1112, 1158 | 1139 |
| ko-KR | 331 | profile | After | 918, 922, 943, 937, 920 | 922 |
| ko-KR | 331 | guest | Before | 1070, 1082, 1103, 1065, 1056 | 1070 |
| ko-KR | 331 | guest | After | 898, 901, 903, 889, 893 | 898 |
| vi-VN | 460 | home | Before | 1507, 1426, 1400, 1433, 1420 | 1426 |
| vi-VN | 460 | home | After | 1128, 1119, 1126, 1103, 1127 | 1126 |
| vi-VN | 460 | profile | Before | 1405, 1426, 1409, 1408, 1392 | 1408 |
| vi-VN | 460 | profile | After | 1168, 1194, 1179, 1204, 1183 | 1183 |
| vi-VN | 460 | guest | Before | 1339, 1345, 1365, 1347, 1333 | 1345 |
| vi-VN | 460 | guest | After | 1169, 1164, 1162, 1155, 1148 | 1162 |

## Live cache withdrawal

Two public thumbnail sizes on a disposable standard test card returned 200 MISS and then 200 HIT via SIN. The publication status was switched to draft in the production database. Both URLs returned 404 BYPASS at the same edge 1.53 seconds later, with the purge queue empty. The temporary card was removed. This exercised the database trigger and Cloudflare delivery path. Other edges were not timed.
