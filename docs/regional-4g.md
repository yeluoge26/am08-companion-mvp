# AM08 regional mobile measurements

Compared 5c7365b with 43b3488. All durations are milliseconds. Each row contains five observations. This small sample does not estimate tail percentiles.

## Live Chrome via Vietnam egress

Public am08.one, vi-VN, fresh context per navigation, added 150 ms latency, 4 Mbps down and 1 Mbps up, CPU throttled 2×, 390 × 844 DPR 2. The live browser run covers the square only. Production guest creation was rate limited. No additional production sessions were created for the comparison.

| Version | Samples | Median |
|---|---|---:|
| before | 1611, 1497, 1460, 1595, 1674 | 1595 |
| after | 971, 961, 1088, 990, 1058 | 990 |

## Local Chrome with simulated regional delays

Same bandwidth, viewport and CPU as above. CDP latency was fixed at 150 ms plus the rounded baseline median total time across HTML, detail, session and preview requests for each region. This conservative approximation includes server and connection time. It does not reproduce a carrier network. The isolated server used a snapshot of public cards and a test guest session with ten messages. The first card was cl-01M7YXYP8MQHBGB0Q1APZSZ3BV. No model response time is included.

Cold opens use fresh contexts. Square and profile wait for visible images to decode and two frames. Guest chat requires message text and an enabled composer. Navigation rows measure hash changes in the same tab from square to profile and then guest chat. Use tests/mobile-4g.py with PERF_LOCALE and PERF_LATENCY_MS, the origin, 5 and a local Playwright storage state for a consenting test guest.

| Locale | Delay | Route | Version | Samples | Median |
|---|---:|---|---|---|---:|
| ja-JP | 352 | home | before | 2402, 2385, 2378, 2396, 2386 | 2386 |
| ja-JP | 352 | home | after | 1446, 1348, 1333, 1370, 1357 | 1357 |
| ja-JP | 352 | profile | before | 1813, 1785, 1778, 1775, 1793 | 1785 |
| ja-JP | 352 | profile | after | 1349, 1313, 1316, 1331, 1308 | 1316 |
| ja-JP | 352 | guest | before | 1729, 1701, 1715, 1712, 1751 | 1715 |
| ja-JP | 352 | guest | after | 1313, 1265, 1275, 1252, 1256 | 1265 |
| ja-JP | 352 | nav-profile | before | 1292, 1347, 1314, 1298, 1347 | 1314 |
| ja-JP | 352 | nav-profile | after | 869, 981, 964, 1014, 946 | 964 |
| ja-JP | 352 | nav-guest | before | 848, 814, 831, 830, 798 | 830 |
| ja-JP | 352 | nav-guest | after | 732, 715, 731, 714, 696 | 715 |
| ko-KR | 331 | home | before | 2321, 2326, 2325, 2328, 2294 | 2325 |
| ko-KR | 331 | home | after | 1396, 1262, 1290, 1279, 1286 | 1286 |
| ko-KR | 331 | profile | before | 1656, 1658, 1646, 1701, 1671 | 1658 |
| ko-KR | 331 | profile | after | 1252, 1217, 1262, 1324, 1208 | 1252 |
| ko-KR | 331 | guest | before | 1634, 1620, 1624, 1624, 1584 | 1624 |
| ko-KR | 331 | guest | after | 1193, 1198, 1191, 1213, 1207 | 1198 |
| ko-KR | 331 | nav-profile | before | 1296, 1196, 1146, 1148, 1247 | 1196 |
| ko-KR | 331 | nav-profile | after | 793, 898, 912, 897, 897 | 897 |
| ko-KR | 331 | nav-guest | before | 796, 781, 765, 781, 765 | 781 |
| ko-KR | 331 | nav-guest | after | 715, 748, 747, 714, 715 | 715 |
| vi-VN | 460 | home | before | 2971, 2958, 2955, 2968, 2942 | 2958 |
| vi-VN | 460 | home | after | 1654, 1611, 1612, 1594, 1630 | 1612 |
| vi-VN | 460 | profile | before | 2211, 2200, 2174, 2196, 2175 | 2196 |
| vi-VN | 460 | profile | after | 1535, 1552, 1556, 1562, 2496 | 1556 |
| vi-VN | 460 | guest | before | 2112, 2131, 2131, 2133, 2139 | 2131 |
| vi-VN | 460 | guest | after | 1477, 1470, 1493, 1468, 1469 | 1470 |
| vi-VN | 460 | nav-profile | before | 1657, 1630, 1547, 1612, 1630 | 1630 |
| vi-VN | 460 | nav-profile | after | 1052, 1096, 1114, 1130, 1079 | 1096 |
| vi-VN | 460 | nav-guest | before | 1030, 1047, 1030, 1048, 1030 | 1030 |
| vi-VN | 460 | nav-guest | after | 998, 981, 964, 931, 965 | 965 |

## Public HTTPS probes

Globalping GET requests to am08.one via Tokyo (NRT), Chuncheon (ICN) and Hanoi (SIN). All 180 responses had HTTP status 200. Times include connection setup and transfer. The session endpoint checks guest state only. The preview endpoint serves public examples. Neither measures a private chat. The HTML shell is shared by hash routes. Mobile thumbnails returned CF-Cache-Status BYPASS in all runs. Keep access checks in place when investigating edge caching.

Use tests/regional-http.py with a Globalping measurement ID identifying the same three probes. Each run requests 90 public measurements. [Baseline HTML](https://api.globalping.io/v1/measurements/262SoxFCi6JswkXQP00021les) and [release HTML](https://api.globalping.io/v1/measurements/2NrXoW7jBydtwj6Cq00021lf0) results may expire.

| Region | Endpoint | Version | Total time samples | Median |
|---|---|---|---|---:|
| JP | home | before | 325, 421, 147, 359, 357 | 357 |
| JP | home | after | 348, 317, 344, 158, 2964 | 344 |
| JP | main | before | 340, 53, 43, 43, 41 | 43 |
| JP | main | after | 390, 535, 40, 42, 41 | 42 |
| JP | image | before | 373, 234, 147, 204, 137 | 204 |
| JP | image | after | 376, 130, 135, 167, 122 | 135 |
| JP | profile | before | 255, 322, 136, 1799, 136 | 255 |
| JP | profile | after | 279, 301, 306, 325, 142 | 301 |
| JP | session | before | 303, 128, 112, 115, 124 | 124 |
| JP | session | after | 264, 124, 102, 146, 120 | 124 |
| JP | preview | before | 328, 306, 134, 107, 149 | 149 |
| JP | preview | after | 160, 153, 341, 331, 145 | 160 |
| KR | home | before | 402, 198, 442, 196, 175 | 198 |
| KR | home | after | 897, 193, 322, 201, 208 | 208 |
| KR | main | before | 527, 61, 68, 43, 44 | 61 |
| KR | main | after | 556, 72, 48, 110, 34 | 72 |
| KR | image | before | 606, 210, 180, 166, 187 | 187 |
| KR | image | after | 549, 161, 196, 176, 165 | 176 |
| KR | profile | before | 253, 184, 209, 167, 178 | 184 |
| KR | profile | after | 407, 151, 168, 179, 163 | 168 |
| KR | session | before | 221, 145, 186, 157, 164 | 164 |
| KR | session | after | 658, 427, 184, 194, 166 | 194 |
| KR | preview | before | 192, 164, 161, 164, 156 | 164 |
| KR | preview | after | 171, 181, 196, 173, 169 | 173 |
| VN | home | before | 424, 294, 307, 295, 280 | 295 |
| VN | home | after | 460, 392, 466, 278, 282 | 392 |
| VN | main | before | 257, 235, 218, 233, 230 | 233 |
| VN | main | after | 372, 247, 202, 224, 204 | 224 |
| VN | image | before | 274, 270, 291, 257, 271 | 271 |
| VN | image | after | 399, 267, 246, 268, 249 | 267 |
| VN | profile | before | 382, 425, 293, 428, 264 | 382 |
| VN | profile | after | 342, 368, 289, 957, 269 | 342 |
| VN | session | before | 371, 359, 341, 400, 260 | 359 |
| VN | session | after | 265, 343, 254, 282, 276 | 276 |
| VN | preview | before | 313, 417, 280, 228, 277 | 280 |
| VN | preview | after | 376, 360, 395, 260, 264 | 360 |
