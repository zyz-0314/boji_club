# 健身训练部位与动作目录

> 所属：数据
> 状态：已确认（2026-12-11），对应实现 `src/core/gym/catalog.ts`
> 范围：训练记录里的健身（`sport = 'strength'`）部位与动作

---

## 1. 部位层级

训练部位分两级：一级为训练分类，二级为具体部位。一条记录可以跨多个一级分类、多选任意二级部位。

| 一级分类 | key | 二级部位（key） |
| --- | --- | --- |
| 上半身 | `upper` | 胸部 `chest`、背部 `back`、肩部 `shoulders`、肱二头肌 `biceps`、肱三头肌 `triceps`、前臂 `forearms` |
| 下半身 | `lower` | 股四头肌 `quads`、腘绳肌 `hamstrings`、臀部 `glutes`、小腿 `calves`、髋内收肌群 `adductors` |
| 核心 | `core` | 腹直肌 `abs`、腹斜肌 `obliques`、深层核心与腰背 `deep_core` |
| 功能性训练 | `functional` | 髋屈肌 `hip_flexors`、胫骨前肌 `tibialis`、髋外展肌 `hip_abductors`、肩袖肌群 `rotator_cuff`、斜方肌 `traps`、竖脊肌 `erectors` |

约定：

- 一级分类只用于界面分组和筛选，不单独存储。
- 按计划分类（Push / Pull / Leg / Core / Arm / Shoulder Day）不进入数据结构，仍由动作组合自然体现。
- 复合动作同时刺激多个部位时，动作归属多个二级部位；选择任一所属部位都能在清单里找到它，不做训练量重复计算。

## 2. 动作目录

每个动作包含：

| 字段 | 说明 |
| --- | --- |
| `id` | 稳定标识，用于匹配与去重 |
| `zh` / `en` | 中文名 / 英文名 |
| `targetsZh` / `targetsEn` | 主要刺激部位（与用户清单一致，如「上胸」「背阔肌」） |
| `parts` | 所属二级部位，可多个 |
| `measure` | 计量方式，缺省 `reps`；计时类动作（平板支撑、侧平板支撑、哥本哈根平板支撑、靠墙静蹲、悬垂）标 `duration` |

- 目录为内置只读数据，约 100 条，覆盖用户 2026-12-11 提供的清单。
- 同名动作（面拉、保加利亚分腿蹲、髋外展机等）在清单里跨部位出现时只保留一条，`parts` 合并。
- 动作名称是数据，不放进 i18n；界面语言为英文时取 `en`，中文时取 `zh`，两种语言都保存。

## 3. 记录结构

```ts
export interface StrengthData {
  /** 旧字段：仅用于历史数据展示，新记录不再写入。 */
  sessionType?: 'full_body' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'core' | 'other';
  bodyParts?: StrengthBodyPart[];
  exercises: ExerciseSet[];
  totalVolumeKg?: number;
  totalSets?: number;
}

export interface ExerciseSet {
  name: string;          // 当前语言的动作名
  nameEn?: string;       // 英文名，便于聚合
  bodyPart?: StrengthBodyPart;
  targetsZh?: string;
  targetsEn?: string;
  measure?: 'reps' | 'duration'; // 缺省按 reps
  sets: { reps?: number; durationSec?: number; weightKg?: number; rpe?: number }[];
  notes?: string;
  feeling?: 'easy' | 'challenging' | 'hard' | 'pain';
}
```

- 次数类动作每组写 `{ reps, weightKg? }`；计时类动作每组写 `{ durationSec, weightKg? }`，不写 `reps`。自定义动作在个人动作库里同时保存 `measure`（缺省 `reps`）。

- 记录级 `bodyParts` 保存用户多选的部位；动作级 `bodyPart` 保存该动作录入时选中的部位。
- 选中目录动作时自动写入 `name`、`nameEn`、`targetsZh`、`targetsEn`；自定义动作只写 `name`。
- `muscleGroups` 保留为历史字段，新记录不写入。
- 历史记录只有 `sessionType` 时，详情页继续用旧 `strengthTypes.*` 文案显示，不迁移数据。

## 4. 交互

1. 训练部位：一级分类用分段选择器切换；切换时下方显示该分类的二级部位 chips，可多选；切换分类不会清空已选部位。
2. 未选任何部位时，「添加动作」禁用并提示先选部位。
3. 添加动作后，动作卡片第一行是「部位 + 动作」两个下拉：
   - 部位下拉只列出已选部位；动作下拉只列出该部位的动作。
   - 选动作后自动带出英文名与刺激部位。
4. 自定义动作：必须填写名称并选择单个训练部位，两者缺一不能保存记录。保存时加入个人动作库（`boji.gym.customExercises.v1`），同名同部位去重；之后会出现在该部位的动作下拉中，与内置动作一起参与排序。下拉中的自定义动作带「自定义」标签，右侧 × 可从动作库删除；动作卡片同样显示该标签。
5. 「选择动作」下拉中的动作清单可自定义排序（拖拽手柄或聚焦后 ↑ / ↓）。顺序按二级部位保存在本地 `boji.gym.exerciseOrder.v1`；排过序的动作在前，其余按目录默认顺序补在后面。该顺序只影响选择列表，不改变记录内动作顺序。
6. 动作卡片继续保留四档感受与逐组录入；组输入按动作计量方式显示为「次数 × 重量」或「时长 (秒) × 重量」。自定义动作在卡片内选择「按次数 / 按时间」。规则见 `04-ux/exercise-measure.md`。
7. 详情页显示部位标签、动作英文名与刺激部位。
