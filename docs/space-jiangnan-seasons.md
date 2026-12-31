# 江南四季

打开中文站的 `/zh/space/` 或英文站的 `/space/`，点左上角的「四季」。墙上的木摆钟也能打开同一扇窗。若此前选了别的房间，从「换个地方」选「江南四季」。

试试「冬雪」。把表盘从早上九点顺时针拨到晚上十点，雪还在落，桥上的灯已经亮了。点下箭头可以收起时钟看风景，点底部的时间再展开。按 Esc 或点右上角的关闭按钮回到书桌。

| 一键选景 | 月份和小屋时间 | 窗外 |
| --- | --- | --- |
| 春晓 | 4 月 07:12 | 桥头开市，竹笼冒着热气 |
| 夏夜 | 7 月 21:16 | 红衣小朋友伸手够萤火虫 |
| 秋暮 | 11 月 16:26 | 小朋友提着灯回家，河边也快亮灯了 |
| 冬雪 | 1 月 09:08 | 小朋友给雪人戴上帽子 |

月份、小时和分钟都可以点开单独选。键盘聚焦在表盘时，方向键一次拨五分钟，按住 Shift 一次拨一小时。转动滚轮也能微调。小屋的钟走得快，现实里过 144 分钟，窗外过一天。月份默认跟着上海的日历走。

选「自动」只交还天气，保留手选的月份和时间。想连月份和时间一起复原，点「回到此刻」。浏览器允许本地存储时，重开页面还能接着看。无痕窗口或存储不可用时，当前页面仍能调钟。

## 河边的一天

选「秋暮」，慢慢把钟从 16:26 拨到 18:03。先看对岸的窗，再看水里的倒影。河岸分成 16 段，第一段在日落前 33 分钟亮灯，最后一段要等到日落后 34 分钟。按小屋时间算，每段灯从暗到亮要四分钟。倒拨时，灯也依次熄灭。过节守岁，河边的灯会多亮一会儿。

码头只有一条路通向镇上。看右手边的廊柱，红衣小朋友从那里走出来，在河灯旁停一会儿，再转身回去。她早上提着篮子，夏夜伸手够萤火虫，雪天给雪人戴上帽子。她走了，雪人还在。夜里十点后她就不再出门了。

可以等她刚走到一半时把天气改成雨。她会先停步，转身走回廊下。再出门才打伞。桥上偶尔有人结伴走过，等他们走完，街上会空一阵。把时钟拨到深夜，已经上桥的人也会走完剩下的路。

## 杭州的天空

时钟标出的气温是杭州附近的月均值。日出、日落也取月平均，按北京时间显示。读者手动选择的雪天不会改变这些数字。切到七月也能选雪，自动模式没有七月雪。

以[杭州站坐标](https://ds.data.jma.go.jp/gmd/tcc/tcc/products/climate/normal/parts/NrmMonth_e.php?stn=58457)为参照，向 [Open-Meteo 历史天气接口](https://open-meteo.com/en/docs/historical-weather-api)请求北纬 30.23 度、东经 120.17 度附近的 ERA5 数据，返回的网格中心在北纬 30.25 度、东经 120.25 度。资料覆盖 1991 至 2020 年的 10,958 天，共 262,992 小时。再分析网格和气象站实测有差别。博客用这组数据模拟季节，不请求定位，也不显示实时预报。

按月把每天分成四个六小时段。先把每小时降雪量达到 0.1 厘米的样本归为雪，其余样本里，降水量达到 0.1 毫米的归为雨。剩下的小时按云量分，低于 40% 算晴。六月午后这一组有 35.8% 的小时归为雨，十月午后为 10.68%。这些比例用来抽取天气，不能当作某一天的降雨概率。

保留书房初次入场的夜雨和第一个晴晨。手选月份后，天气按所在时段的比例变化。让钟自己走，第二天中午起也遵循这套规律。每段用固定种子，拨回同一段时间还能找回那场雨。季节、天气和光线都由房间的钟驱动，雨声跟随降雨量。春节和元旦按[真实节日](space-new-year.md)判断。过节当月，入夜就能看到两岸放烟花，手选雪夜也一样。调到其他月份，桥上照常有人走过，远处的烟花暂停。窗边的「迎接新年」一年四季都能打开。

## 维护与复现

[SunCalc](https://github.com/mourner/suncalc)适合按地点和日期计算太阳方位，书房只选到月份。这里用每月平均日出日落确定昼长，把日弧压进窗户能看见的天空。参考 [Three.js Sky](https://threejs.org/docs/pages/Sky.html) 把太阳和天空分开控制的做法，沿用原图里的山脊遮挡太阳和星光。玻璃外的四种动效共用一个 [Points](https://threejs.org/docs/pages/Points.html) 对象。移到窗边，眼前的雪花会比远处的雪花大。

[小镇作息](../assets/js/space/jiangnan-routine.mjs)决定出门的时机，脚步只跟着画面时间走。参考 [Godot 的 PathFollow2D](https://docs.godotengine.org/en/stable/classes/class_pathfollow2d.html)，把两岸和桥面接成一条按距离行进的路线。每次仅放行一人或一对同行者，两拨之间留 13 到 24 秒。没有相向人流，无需引入 [NavigationAgent2D](https://docs.godotengine.org/en/stable/classes/class_navigationagent2d.html) 的动态避让。近岸的[来访记录](../assets/js/space/jiangnan-visit.mjs)保存位置、速度和随身物件。开启安静模式会停在当前姿势，静止时手动换景则直接展示新场景。

[采样脚本](../scripts/space-hangzhou-climate.mjs)只在手动更新数据时访问网络。按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用 Open-Meteo 的 ERA5 历史数据，聚合、分类并取整后保存到[月表](../assets/js/space/hangzhou-climate.mjs)。生成新表后先比较差异。若已有每日、每小时的两份原始 JSON，按顺序将文件路径作为参数传入即可离线复算。

```sh
node scripts/space-hangzhou-climate.mjs > /tmp/hangzhou-climate.mjs
diff -u assets/js/space/hangzhou-climate.mjs /tmp/hangzhou-climate.mjs
node --test scripts/space-jiangnan-life.test.mjs scripts/space-jiangnan-seasons.test.mjs scripts/space-room-time.test.mjs scripts/space-magic-clock.test.mjs
```

用 Hugo 构建后运行 `tests/e2e/space-seasons.spec.ts`。手动验收时分别在桌面和手机上看一次夜雪，确认雨滴和雨声都停了。再开安静模式或系统的「减少动态效果」，拨钟仍应立即改变光线。
