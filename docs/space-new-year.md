# 江南书房的烟花

中文入口在 `/zh/space/`，英文入口在 `/space/`。过年时坐在书桌前，隔着雨窗可以看见远处的烟花。点「迎接新年」，红帘从中间拉开，石桥两边亮起灯，小熊在外窗沿上看烟花。点夜空也能放一朵，第一次是粉色的心。

## 什么时候出现

每年 12 月 24 日到次年 1 月 7 日，以及腊月廿三到正月十五，座位前会多一个「迎接新年」按钮。外窗沿上摆着小熊和咖啡。入夜后，桥上方会放烟花。其余日子先点书房的玻璃窗，到窗边仍有「迎接新年」。房间里的钟可以调昼夜。节日按进房时的上海日期算，拨钟不会改动。

日期在 [festival.mjs](../assets/js/space/new-year/festival.mjs) 维护。本机有一版日历把 2027 年春节算晚了一天，因此这一季按[香港天文台年历](https://www.hko.gov.hk/tc/gts/time/calendar/pdf/files/2027.pdf)取 1 月 30 日至 2 月 20 日。其他年份使用浏览器的中国农历，缺少相关支持的设备仍保留公历跨年和常驻窗边入口。

## 两个视角

[室外远景](../assets/js/space/new-year/exterior.mjs)挂在江南原有的 Three.js 场景里。烟花通过深度测试，走动时实木窗框会挡住它。小熊与咖啡杯按外窗沿的尺寸建模。桌灯容易遮住熊头，回归时要分别从座位和窗前看。

[窗边近景](../assets/js/space/new-year/window.mjs)使用单独的画面，仍以同一座石桥为参照。河岸参照原有的 `jiangnan-vista-study-v2.png`，小熊参照此前的红围巾书房插画，两层由内置 imagegen 生成。[窗沿木纹](https://polyhaven.com/a/wood_table_001)沿用仓库现有材质。点按钮后才请求近景脚本和两张 WebP。关闭时停绘、释放画布，焦点回到按钮，桌面和相机留在原处。

拉帘参考了 [Three.js 布料的约束求解](https://github.com/mrdoob/three.js/blob/r126/examples/webgl_animation_cloth.html) 和 [PixiJS 的平面网格](https://github.com/pixijs/pixijs/blob/dev/src/scene/mesh-plane/MeshPlane.ts)。近景只要表现帘顶先动、帘脚稍后跟上，按高度逐行绘制褶皱和金线就够了。烟花参考 [Fireworks JS](https://github.com/crashmax-dev/fireworks-js) 的阻力和余迹。这里从同一份[时间表](../assets/js/space/new-year/score.mjs)计算火星、倒影和受光，便于暂停和逐帧导出。没有新增运行时依赖。

## 桥上的行人和岸边的小朋友

两幅窗景里的石桥高度不同。每次只来一名路人或一对同行者，走完两岸和石桥才离开。[行人](../assets/js/space/jiangnan-street.mjs)沿各自的桥面走。孩子和家长牵着手过桥，孩子步子短，要多迈几步。下雨时能看见伞，天冷了会围围巾。平常的深夜行人渐少，过年时两岸还亮着灯。

[书房](../assets/js/space/jiangnan-town.mjs)把整条街画在一张透明贴图上，放到原来全景图的对应位置。相机转动时，脚下的路、挡住衣摆的栏杆和行人一起移动。对照过 Three.js 的 [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) 和 [AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html)。前者适合重复的立体零件，外窗沿的小熊沿用这个办法。后者适合有独立动作片段的模型。桥上的人只有几十像素高，共用一张贴图就可以借用原来的全景着色器。切到简化的几何场景时，桥面不同，行人也随之隐藏。

拉开红帘，近岸的[木台](../assets/js/space/new-year/quay.mjs)上能看见穿红衣的小朋友在玩仙女棒。烟花在对岸亮起来，孩子也抬起手。火星离开棒尖后继续下落。要改抬手时机，可以对照[烟花时间表](../assets/js/space/new-year/score.mjs)看第一朵金柳、爱心和最后一次齐放。横屏能看到更多院落，竖屏从还在画面里的巷口挑选[起点](../assets/js/space/new-year/sparks.mjs)。

## 验证

运行 `node --test scripts/space-new-year.test.mjs scripts/space-jiangnan-town.test.mjs scripts/space-window-view.test.mjs` 检查节日边界和画幅。测试还会检查资源释放和快速退出后再次进入的情况。看画面时留意牵手过桥的孩子有没有跟上大人，竖屏里能否看见桥顶和两岸的烟花。用 `hugo server` 试中英文入口，改完模板再用 `hugo --minify` 检查生产构建。

在书房和窗边各进入一次。点夜空后暂停，合帘再打开。按 Esc 应回到进入前的视角。系统开启「减少动态效果」或书房开启安静模式时，先呈现静帧，读者仍能主动播放。若近景图片加载失败，回书房后可重试。
