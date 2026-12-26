# 健身动作计量方式（次数 / 时长）

> 所属：交互
> 状态：已确认（2026-12-15）
> 相关：`02-data/activity-model.md`、`02-data/gym-catalog.md`、`04-ux/screens.md`

---

## 1. 规则

1. 计量方式按**动作**区分，不在同一动作内按组切换：
   - `reps`：按次数，每组记录「次数 × 重量（可选）」。默认值。
   - `duration`：按时间，每组记录「时长（秒）× 重量（可选）」。用于平板支撑、靠墙静蹲、悬垂等静态保持动作，负重时仍可填重量。
2. 内置动作由目录标注 `measure`；未标注的一律按 `reps`。
3. 自定义动作在录入卡片中选择「按次数 / 按时间」，该选择随动作一起保存进个人动作库，下次选用时自动带出。
4. 旧记录没有 `measure` 字段，按 `reps` 读取；若只有 `durationSec` 且没有有效 `reps`，按 `duration` 读取。

## 2. 当前按时间计量的内置动作

| 动作 | 部位 | 计量 |
| --- | --- | --- |
| 平板支撑 Plank | 深层核心 | `duration` |
| 侧平板支撑 Side Plank | 腹斜肌 | `duration` |
| 哥本哈根平板支撑 Copenhagen Plank | 髋内收肌群 | `duration` |
| 靠墙静蹲 Wall Sit | 股四头肌 | `duration` |
| 悬垂 Dead Hang | 前臂 | `duration` |

其余内置动作（含农夫行走、死虫式等）保持 `reps`。

## 3. 数据

```ts
export type ExerciseMeasure = 'reps' | 'duration';

export interface ExerciseSetEntry {
  reps?: number;        // reps 模式必填；duration 模式不写入
  durationSec?: number; // duration 模式必填
  weightKg?: number;
  rpe?: number;
}

export interface ExerciseSet {
  // ...
  measure?: ExerciseMeasure; // 缺省视为 'reps'
  sets: ExerciseSetEntry[];
}
```

- 计时类的组只写 `{ durationSec, weightKg? }`，不写 `reps: 0`。
- `CustomExercise` 增加 `measure?: ExerciseMeasure`（本地键 `boji.gym.customExercises.v1`，缺省 `reps`）。
- 计划课次 `PlanItem.measure === 'duration'` 生成的最小活动同步写入 `measure: 'duration'` 与 `{ durationSec, weightKg? }`。

## 4. 界面

1. 记录表单动作卡片：
   - `reps`：每组列为「次数 × 重量 (kg)」，与现在一致。
   - `duration`：每组列为「时长 (秒) × 重量 (kg)」，输入支持纯秒数（如 `45`）或 `分:秒`（如 `1:30`）。
   - 自定义动作卡片在名称下方提供「按次数 / 按时间」选择。
   - 卡片右上方的组数汇总、保存校验都按当前计量方式判断有效组（次数 > 0 或时长 > 0）。
2. 活动详情：计时类组显示为 `45s`（≥ 60 秒显示为 `1:30`），有重量时显示 `45s × 10 kg`；次数类保持 `8 次` / `8 × 90 kg`。
3. 组数统计、肌肉热图、训练负荷（组数 × RPE × 2）不区分计量方式，每个有效组计 1 组；总容量 `totalVolumeKg` 只累计次数类动作。

## 5. 验收

- 选平板支撑后，组输入自动变为时长列，保存后记录中无 `reps`、有 `durationSec`，详情页显示时长。
- 同一个动作在不同记录中可保持其计量方式；自定义计时动作保存后再次选择仍是按时间。
- 旧记录编辑后保存保持原样；旧计时记录（`reps: 0` + `durationSec`）打开编辑时自动进入按时间模式。
- 计划中的时长类动作打卡生成记录后，详情和编辑页均为按时间模式。
