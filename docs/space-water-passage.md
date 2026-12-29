# Space 后门和露台

江南夜雨的后门和其余六间咖啡馆的露台在同一条路线上。下一站取自 `data/space_cafe.yml` 的顺序，最后一站回到江南。场景选择器仍可单独使用。

## 行走

- 在江南，面向后门靠近，或点击门扇。开门后松手可以留在门口。继续向前走，越过石阶尽头才会落水。后退、按 Esc 或点回转图标能回到原处。
- 在其他房间，穿过玻璃墙中间的开口，走到露台。面向水池，从两盏灯中间走出去。沿露台边缘横移不会触发穿越。
- 键盘可用 WASD 和方向键。触屏可以按方向键，也可以在开门后点门外，或站在露台上点水面。减少动态效果和安静模式保留主动行走，省去镜头飞行和水下等待。

## 场景交接

`water-passage.mjs` 负责边界、落体、下沉和水纹。两个渲染器各自用已有帧循环驱动镜头。水面遮罩归 `mountCafe` 所有，换渲染器期间保持覆盖。新场景完成首帧后才更新场景选择和本地偏好。渲染失败时沿用工作区恢复路径。

阅读位置跟随同一组窗口节点，只有恢复到可操作的工作区时才写回。检查时在笔记里留一段文字，打开一篇文章并滚动，离开工作区走过后门，再从禅庭回到工作区，核对草稿、选区、文章和滚动位置。

## 回归

- `node --test scripts/space-jiangnan-door*.test.mjs scripts/space-workspace-scroll-state.test.mjs scripts/space-cafe.test.mjs`
- 在现有 Playwright 站点产物上运行 `npx playwright test tests/e2e/space-door-excursion.spec.ts --project=desktop --workers=1`。用例内设置了 1440 和 390 像素视口、触控和减少动态效果。触控仿真不能代表真机帧率。
