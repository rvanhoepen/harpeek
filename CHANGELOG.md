# Changelog

## [0.1.1](https://github.com/rvanhoepen/harpeek/compare/v0.1.0...v0.1.1) (2026-12-28)


### Features

* give each finding a stable ID ([599728f](https://github.com/rvanhoepen/harpeek/commit/599728fe894453db659502359dff20a05eb2a975))


### Bug Fixes

* name each exposure's place once and say scan values are masked ([c18dce8](https://github.com/rvanhoepen/harpeek/commit/c18dce8119fa05931e792ed21789c84ec5c59979))
* read Playwright HARs with requests that got no response ([7284768](https://github.com/rvanhoepen/harpeek/commit/72847683bb4d7d517aecaa1f7c2e0e9e01dce543))


### Miscellaneous Chores

* release 0.1.1 with finding IDs ([63ef5b4](https://github.com/rvanhoepen/harpeek/commit/63ef5b4518755bf4a3a5c2bb6c849550f4855413))

## 0.1.0 (2026-12-28)


### Features

* add cache-aware analysis and comparison ([09914c5](https://github.com/rvanhoepen/harpeek/commit/09914c59c145715aac7617431db1749cd8f90183))
* add confidence, explanation and potential impact to findings ([abdcc53](https://github.com/rvanhoepen/harpeek/commit/abdcc53ae3fddabdcbb5fa6f009fe8c255622636))
* add endpoints, resources, waterfall and issues to the compare ([3623ab9](https://github.com/rvanhoepen/harpeek/commit/3623ab96847b249c5ce3512cf3b33a0c92476f1c))
* add HAR types and JSON parser ([e23e46f](https://github.com/rvanhoepen/harpeek/commit/e23e46f77c6b85d04a1ed76aadf7aec5a3df407f))
* add hosts to reports with --include-hosts or the export dialog ([cbb2c7f](https://github.com/rvanhoepen/harpeek/commit/cbb2c7f6ee0502e667f684fc7482a8565a66b5b9))
* add interactive inspector shell with overview ([0edccc9](https://github.com/rvanhoepen/harpeek/commit/0edccc9ea8a38bd8ce3e4b217bc5168c32cf61be))
* add issues view to the inspector ([202ed7a](https://github.com/rvanhoepen/harpeek/commit/202ed7af4a214afc9978dd29825672d6a78588b3))
* add page timing and richer diagnostics ([3a719d9](https://github.com/rvanhoepen/harpeek/commit/3a719d98df7d7f534e7efc345a6486f914797239))
* add request details pane to the inspector ([3901e2a](https://github.com/rvanhoepen/harpeek/commit/3901e2a475945725e4b605a2555eb9e7d5c1d495))
* add requests view to the inspector ([0cf909a](https://github.com/rvanhoepen/harpeek/commit/0cf909ad80b0169d9d9e80a2eb9bc1fb79b3a857))
* add reusable terminal table renderer ([d467b82](https://github.com/rvanhoepen/harpeek/commit/d467b82201050620d794aebc55602d9bfcee61aa))
* add the export key to the interactive compare ([34f7979](https://github.com/rvanhoepen/harpeek/commit/34f79798765511e6ababc09b0a616de3888c93d4))
* add the interactive compare with its overview ([cf53387](https://github.com/rvanhoepen/harpeek/commit/cf533876ce08bd0daa748b17c13b721205d70e74))
* add waterfall view to the inspector ([efa8a3e](https://github.com/rvanhoepen/harpeek/commit/efa8a3e822f283b82dd5022218930f5ebdef89ea))
* analyze resource sizes and network transfers ([d765525](https://github.com/rvanhoepen/harpeek/commit/d765525e306d26c8216ce80c9564740929e2c45e))
* color the scan's verdict and severities ([7e2d316](https://github.com/rvanhoepen/harpeek/commit/7e2d3160841ad901d3b46d8c0652bca97a737fb5))
* compare HAR captures with performance deltas ([b656b54](https://github.com/rvanhoepen/harpeek/commit/b656b54e508dfbb194efff16aed7b940db0f6962))
* copy the comparison as Markdown to the clipboard ([5824b18](https://github.com/rvanhoepen/harpeek/commit/5824b18bf1194f9e762e5f1019001bf7fd050ed7))
* detect network performance issues ([7838730](https://github.com/rvanhoepen/harpeek/commit/78387306beb596f5643eeccd5dd4859301e9a048))
* draw the scan-frame icon in the inspector header ([b1bd285](https://github.com/rvanhoepen/harpeek/commit/b1bd28505080146ad9b8091b73f26ffdb5987da6))
* filter request, endpoint and resource lists with / ([c60c0dd](https://github.com/rvanhoepen/harpeek/commit/c60c0dd1dad9bea654fd7a6cc351900209e936f4))
* flag endpoint changes that rest on few samples ([81cf013](https://github.com/rvanhoepen/harpeek/commit/81cf013920d01da45966623df794559ebe1459d6))
* format latency with two decimal places ([dbf366b](https://github.com/rvanhoepen/harpeek/commit/dbf366be87900a905e4cbd8a16386de9ffdf54b8))
* implement HAR analysis CLI ([6b635c3](https://github.com/rvanhoepen/harpeek/commit/6b635c3deff559447c5f4a5bc152e45c0f7f6538))
* implement request statistics engine ([4b68cba](https://github.com/rvanhoepen/harpeek/commit/4b68cbad5a8a02adb6b93a9b0f06718745cc1cc1))
* list exposures in request details and reveal values with V ([b68cad5](https://github.com/rvanhoepen/harpeek/commit/b68cad5aa574253c38736af018b02d9fcf3b7980))
* match endpoints across origins with --ignore-origin ([95bc6df](https://github.com/rvanhoepen/harpeek/commit/95bc6dfa756143f6358de374afe10898a98f613a))
* offer showing or hiding hosts in the footer ([a48cf95](https://github.com/rvanhoepen/harpeek/commit/a48cf95c826ef4252fa0f0e764d1ee8c5011928b))
* open a launcher when harpeek runs without arguments ([02ee0fe](https://github.com/rvanhoepen/harpeek/commit/02ee0fe4d3231f3cd94555289a0369e48d5513a8))
* open the comparison with a verdict and what moved ([27becde](https://github.com/rvanhoepen/harpeek/commit/27becde2598449982301e5a080799572c2d4e320))
* print the version with --version ([943bd4c](https://github.com/rvanhoepen/harpeek/commit/943bd4c96f119f0a7af4a056175ae1bf1ef17f81))
* rank findings by impact with recommendations ([13e5413](https://github.com/rvanhoepen/harpeek/commit/13e541325ae623751e1ebc4fd32fef7938837ef5))
* read a capture from stdin with - ([08800bd](https://github.com/rvanhoepen/harpeek/commit/08800bd93360ba622735751980aaa9a26d4d2e2a))
* save the interactive compare as Markdown with e ([26ed738](https://github.com/rvanhoepen/harpeek/commit/26ed7381c56bdb6e86ffed7e71f4bb5321361967))
* say which capture can't be read and why ([f6ecfd3](https://github.com/rvanhoepen/harpeek/commit/f6ecfd37282a20435eb8682cfe10f5d8ff021e03))
* scan a capture for what it would leak with harpeek scan ([817518c](https://github.com/rvanhoepen/harpeek/commit/817518cdfa02953b4ee140f93cffb67289f9ef9b))
* separate the details pane with a vertical line ([aeadeda](https://github.com/rvanhoepen/harpeek/commit/aeadedad355d0881cd6eb6483ca4120b9477c952))
* ship a binary for Macs with Apple silicon ([e26db49](https://github.com/rvanhoepen/harpeek/commit/e26db495c623f7345b226bf7493b8f2525faa7eb))
* show hosts on screen with H ([4129a69](https://github.com/rvanhoepen/harpeek/commit/4129a691efe4a671bda88234e50c4a81f06b1c60))
* show redacted request paths in the inspector ([4677f9c](https://github.com/rvanhoepen/harpeek/commit/4677f9c66c12052d79ecbfb5d6fbaaeae4552c7b))
* show the details pane by default on wide terminals ([2ec960c](https://github.com/rvanhoepen/harpeek/commit/2ec960ca83cc3cfdfc97898777047bc504f265ba))
* show the keys for each view with ? ([3488fcb](https://github.com/rvanhoepen/harpeek/commit/3488fcbed846b8f86ff2ede736e7a5bf34d4009f))
* show what a capture would leak in the inspector's Exposure view ([aa7bdf4](https://github.com/rvanhoepen/harpeek/commit/aa7bdf45e0effd4ef46586ac6f4bc7bc33b93ce1))
* show what needs attention, a timeline and the slowest requests on the inspector Overview ([c44412e](https://github.com/rvanhoepen/harpeek/commit/c44412ee9a89f39c0acf22cc1e03144e4c8a43ea))
* sort requests by duration, size or status with s ([e5b7a6a](https://github.com/rvanhoepen/harpeek/commit/e5b7a6a51890cc7a5d88352bfc6501aff56259e0))
* use the Harpeek mark as the icon ([58c458c](https://github.com/rvanhoepen/harpeek/commit/58c458c1c5c180b3dcee28fbccdcc7ddbed9e7f8))
* warn in the export dialog when hosts are included ([f4129ba](https://github.com/rvanhoepen/harpeek/commit/f4129ba4d81a6e2de9c16854dad0a8116a9e9eba))
* write analyze and compare reports as Markdown ([8de3488](https://github.com/rvanhoepen/harpeek/commit/8de34884fff5be6e00ad76f527f5791cf1410b21))
* write reports as JSON and export JSON from the compare ([5405286](https://github.com/rvanhoepen/harpeek/commit/5405286ed95c438adbbb0f01ab896fb849d8d5ec))


### Bug Fixes

* bound sizes and saturate byte totals so huge values can't overflow ([1c0a902](https://github.com/rvanhoepen/harpeek/commit/1c0a90265974fd273073abdc8b463081256f7220))
* build the macOS binary for macOS 14.4, the oldest Blood supports ([a473ca9](https://github.com/rvanhoepen/harpeek/commit/a473ca97c392333b83c1d4a819645d884dd4df29))
* count example addresses in placeholder fields as low risk in scan ([6ef558c](https://github.com/rvanhoepen/harpeek/commit/6ef558c6b886252c84ec4c8e3fa20ed80d11b12e))
* keep the Linux binary running on glibc 2.34 ([cf82e43](https://github.com/rvanhoepen/harpeek/commit/cf82e4343ca571368a48b823f185b8fb68c428ab))
* pad table cells by character so arrows keep columns aligned ([ac0dbd6](https://github.com/rvanhoepen/harpeek/commit/ac0dbd6d6214d0e37f3f7797d70c09bc7a5c3451))
* redraw rows instead of scrolling them under Zellij ([bedded3](https://github.com/rvanhoepen/harpeek/commit/bedded3cac1f5d6b2f6ea67be2cf2928d04e9aee))


### Performance Improvements

* find API waterfalls without comparing every pair of requests ([8e7a35f](https://github.com/rvanhoepen/harpeek/commit/8e7a35f98cff932d6af78ef9f4047911bedf6636))
