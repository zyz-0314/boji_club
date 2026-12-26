import type { ExerciseMeasure, StrengthBodyGroup, StrengthBodyPart } from '@/core/models';

export interface GymExerciseDef {
  id: string;
  zh: string;
  en: string;
  targetsZh: string;
  targetsEn: string;
  parts: StrengthBodyPart[];
  /** 缺省按 'reps'。计时类动作标 'duration'。 */
  measure?: ExerciseMeasure;
}

export const STRENGTH_GROUPS: StrengthBodyGroup[] = ['upper', 'lower', 'core', 'functional'];

export const GROUP_PARTS: Record<StrengthBodyGroup, StrengthBodyPart[]> = {
  upper: ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms'],
  lower: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors'],
  core: ['abs', 'obliques', 'deep_core'],
  functional: ['hip_flexors', 'tibialis', 'hip_abductors', 'rotator_cuff', 'traps', 'erectors'],
};

export const ALL_PARTS: StrengthBodyPart[] = STRENGTH_GROUPS.flatMap(
  (group) => GROUP_PARTS[group],
);

export function groupOfPart(part: StrengthBodyPart): StrengthBodyGroup {
  const group = STRENGTH_GROUPS.find((key) => GROUP_PARTS[key].includes(part));
  return group ?? 'upper';
}

export const GYM_EXERCISES: GymExerciseDef[] = [
  // 胸部
  { id: 'incline-dumbbell-press', zh: '上斜哑铃卧推', en: 'Incline Dumbbell Press', targetsZh: '上胸', targetsEn: 'Upper chest', parts: ['chest'] },
  { id: 'incline-barbell-press', zh: '上斜杠铃卧推', en: 'Incline Barbell Press', targetsZh: '上胸', targetsEn: 'Upper chest', parts: ['chest'] },
  { id: 'flat-dumbbell-press', zh: '平板哑铃卧推', en: 'Flat Dumbbell Press', targetsZh: '中胸', targetsEn: 'Mid chest', parts: ['chest'] },
  { id: 'flat-barbell-bench', zh: '平板杠铃卧推', en: 'Flat Barbell Bench Press', targetsZh: '中胸', targetsEn: 'Mid chest', parts: ['chest'] },
  { id: 'decline-bench', zh: '下斜卧推', en: 'Decline Bench Press', targetsZh: '下胸', targetsEn: 'Lower chest', parts: ['chest'] },
  { id: 'machine-chest-press', zh: '器械推胸', en: 'Chest Press Machine', targetsZh: '整体胸部', targetsEn: 'Overall chest', parts: ['chest'] },
  { id: 'dumbbell-fly', zh: '哑铃飞鸟', en: 'Dumbbell Fly', targetsZh: '胸大肌', targetsEn: 'Pectoralis major', parts: ['chest'] },
  { id: 'cable-fly', zh: '绳索夹胸', en: 'Cable Fly', targetsZh: '胸大肌', targetsEn: 'Pectoralis major', parts: ['chest'] },
  { id: 'pec-deck-fly', zh: '蝴蝶机夹胸', en: 'Pec Deck Fly', targetsZh: '胸大肌', targetsEn: 'Pectoralis major', parts: ['chest'] },
  { id: 'push-up', zh: '俯卧撑', en: 'Push-up', targetsZh: '胸部、肱三头肌', targetsEn: 'Chest, triceps', parts: ['chest'] },

  // 背部
  { id: 'pull-up', zh: '引体向上', en: 'Pull-up', targetsZh: '背阔肌', targetsEn: 'Latissimus dorsi', parts: ['back'] },
  { id: 'lat-pulldown', zh: '高位下拉', en: 'Lat Pulldown', targetsZh: '背阔肌', targetsEn: 'Latissimus dorsi', parts: ['back'] },
  { id: 'seated-cable-row', zh: '坐姿绳索划船', en: 'Seated Cable Row', targetsZh: '背阔肌、中背', targetsEn: 'Lats, mid-back', parts: ['back', 'traps'] },
  { id: 'bent-over-barbell-row', zh: '杠铃俯身划船', en: 'Bent-over Barbell Row', targetsZh: '中背、背阔肌', targetsEn: 'Mid-back, lats', parts: ['back', 'traps'] },
  { id: 'single-arm-dumbbell-row', zh: '单臂哑铃划船', en: 'Single-arm Dumbbell Row', targetsZh: '背阔肌', targetsEn: 'Latissimus dorsi', parts: ['back'] },
  { id: 'chest-supported-row', zh: '胸托划船', en: 'Chest-supported Row', targetsZh: '中背', targetsEn: 'Mid-back', parts: ['back'] },
  { id: 't-bar-row', zh: 'T杠划船', en: 'T-bar Row', targetsZh: '中背、背阔肌', targetsEn: 'Mid-back, lats', parts: ['back'] },
  { id: 'straight-arm-pulldown', zh: '直臂下压', en: 'Straight-arm Pulldown', targetsZh: '背阔肌', targetsEn: 'Latissimus dorsi', parts: ['back'] },
  { id: 'reverse-pec-deck', zh: '反向蝴蝶机', en: 'Reverse Pec Deck', targetsZh: '后束三角肌、菱形肌', targetsEn: 'Rear delts, rhomboids', parts: ['back'] },

  // 肩部
  { id: 'dumbbell-shoulder-press', zh: '哑铃肩推', en: 'Dumbbell Shoulder Press', targetsZh: '前束、中束', targetsEn: 'Front & side delts', parts: ['shoulders'] },
  { id: 'barbell-overhead-press', zh: '杠铃推举', en: 'Barbell Overhead Press', targetsZh: '前束、中束', targetsEn: 'Front & side delts', parts: ['shoulders'] },
  { id: 'machine-shoulder-press', zh: '器械肩推', en: 'Machine Shoulder Press', targetsZh: '前束、中束', targetsEn: 'Front & side delts', parts: ['shoulders'] },
  { id: 'dumbbell-lateral-raise', zh: '哑铃侧平举', en: 'Dumbbell Lateral Raise', targetsZh: '中束', targetsEn: 'Side delts', parts: ['shoulders'] },
  { id: 'cable-lateral-raise', zh: '绳索侧平举', en: 'Cable Lateral Raise', targetsZh: '中束', targetsEn: 'Side delts', parts: ['shoulders'] },
  { id: 'dumbbell-front-raise', zh: '哑铃前平举', en: 'Dumbbell Front Raise', targetsZh: '前束', targetsEn: 'Front delts', parts: ['shoulders'] },
  { id: 'cable-front-raise', zh: '绳索前平举', en: 'Cable Front Raise', targetsZh: '前束', targetsEn: 'Front delts', parts: ['shoulders'] },
  { id: 'bent-over-rear-delt-fly', zh: '俯身哑铃飞鸟', en: 'Bent-over Rear Delt Fly', targetsZh: '后束', targetsEn: 'Rear delts', parts: ['shoulders'] },
  { id: 'cable-reverse-fly', zh: '绳索反向飞鸟', en: 'Cable Reverse Fly', targetsZh: '后束', targetsEn: 'Rear delts', parts: ['shoulders'] },
  { id: 'face-pull', zh: '绳索面拉', en: 'Face Pull', targetsZh: '后束三角肌、斜方肌、肩袖', targetsEn: 'Rear delts, traps, rotator cuff', parts: ['back', 'shoulders', 'traps'] },

  // 肱二头肌
  { id: 'dumbbell-curl', zh: '哑铃弯举', en: 'Dumbbell Curl', targetsZh: '肱二头肌', targetsEn: 'Biceps', parts: ['biceps'] },
  { id: 'barbell-curl', zh: '杠铃弯举', en: 'Barbell Curl', targetsZh: '肱二头肌', targetsEn: 'Biceps', parts: ['biceps'] },
  { id: 'ez-bar-curl', zh: 'EZ杠弯举', en: 'EZ Bar Curl', targetsZh: '肱二头肌', targetsEn: 'Biceps', parts: ['biceps'] },
  { id: 'incline-dumbbell-curl', zh: '上斜哑铃弯举', en: 'Incline Dumbbell Curl', targetsZh: '肱二头肌长头', targetsEn: 'Biceps long head', parts: ['biceps'] },
  { id: 'concentration-curl', zh: '集中弯举', en: 'Concentration Curl', targetsZh: '肱二头肌', targetsEn: 'Biceps', parts: ['biceps'] },
  { id: 'preacher-curl', zh: '牧师凳弯举', en: 'Preacher Curl', targetsZh: '肱二头肌', targetsEn: 'Biceps', parts: ['biceps'] },
  { id: 'hammer-curl', zh: '锤式弯举', en: 'Hammer Curl', targetsZh: '肱肌、肱桡肌', targetsEn: 'Brachialis, brachioradialis', parts: ['biceps', 'forearms'] },
  { id: 'cable-curl', zh: '绳索弯举', en: 'Cable Curl', targetsZh: '肱二头肌', targetsEn: 'Biceps', parts: ['biceps'] },

  // 肱三头肌
  { id: 'cable-triceps-pushdown', zh: '绳索下压', en: 'Cable Triceps Pushdown', targetsZh: '外侧头、内侧头', targetsEn: 'Lateral & medial heads', parts: ['triceps'] },
  { id: 'straight-bar-pushdown', zh: '直杆下压', en: 'Straight Bar Pushdown', targetsZh: '肱三头肌', targetsEn: 'Triceps', parts: ['triceps'] },
  { id: 'overhead-cable-extension', zh: '过顶绳索臂屈伸', en: 'Overhead Cable Extension', targetsZh: '长头', targetsEn: 'Long head', parts: ['triceps'] },
  { id: 'overhead-dumbbell-extension', zh: '哑铃过顶臂屈伸', en: 'Overhead Dumbbell Extension', targetsZh: '长头', targetsEn: 'Long head', parts: ['triceps'] },
  { id: 'skull-crusher', zh: '仰卧臂屈伸', en: 'Skull Crusher', targetsZh: '肱三头肌', targetsEn: 'Triceps', parts: ['triceps'] },
  { id: 'close-grip-bench', zh: '窄距卧推', en: 'Close-grip Bench Press', targetsZh: '肱三头肌', targetsEn: 'Triceps', parts: ['triceps'] },
  { id: 'triceps-dips', zh: '双杠臂屈伸', en: 'Triceps Dips', targetsZh: '肱三头肌、胸部', targetsEn: 'Triceps, chest', parts: ['triceps'] },

  // 前臂
  { id: 'wrist-curl', zh: '哑铃腕弯举', en: 'Wrist Curl', targetsZh: '前臂屈肌', targetsEn: 'Wrist flexors', parts: ['forearms'] },
  { id: 'reverse-wrist-curl', zh: '反向腕弯举', en: 'Reverse Wrist Curl', targetsZh: '前臂伸肌', targetsEn: 'Wrist extensors', parts: ['forearms'] },
  { id: 'reverse-curl', zh: '反握弯举', en: 'Reverse Curl', targetsZh: '肱桡肌、前臂', targetsEn: 'Brachioradialis, forearms', parts: ['forearms', 'biceps'] },
  { id: 'farmers-walk', zh: '农夫行走', en: "Farmer's Walk", targetsZh: '握力、前臂', targetsEn: 'Grip, forearms', parts: ['forearms'] },
  { id: 'dead-hang', zh: '悬垂', en: 'Dead Hang', targetsZh: '握力、前臂', targetsEn: 'Grip, forearms', parts: ['forearms'], measure: 'duration' },

  // 股四头肌
  { id: 'barbell-squat', zh: '杠铃深蹲', en: 'Barbell Squat', targetsZh: '股四头肌、臀部', targetsEn: 'Quads, glutes', parts: ['quads', 'glutes'] },
  { id: 'front-squat', zh: '前蹲', en: 'Front Squat', targetsZh: '股四头肌', targetsEn: 'Quads', parts: ['quads'] },
  { id: 'goblet-squat', zh: '高脚杯深蹲', en: 'Goblet Squat', targetsZh: '股四头肌', targetsEn: 'Quads', parts: ['quads'] },
  { id: 'leg-press', zh: '腿举', en: 'Leg Press', targetsZh: '股四头肌、臀部', targetsEn: 'Quads, glutes', parts: ['quads', 'glutes'] },
  { id: 'leg-extension', zh: '腿屈伸', en: 'Leg Extension', targetsZh: '股四头肌', targetsEn: 'Quads', parts: ['quads'] },
  { id: 'bulgarian-split-squat', zh: '保加利亚分腿蹲', en: 'Bulgarian Split Squat', targetsZh: '股四头肌、臀部', targetsEn: 'Quads, glutes', parts: ['quads', 'glutes'] },
  { id: 'lunges', zh: '箭步蹲', en: 'Lunges', targetsZh: '股四头肌、臀部', targetsEn: 'Quads, glutes', parts: ['quads', 'glutes'] },
  { id: 'step-up', zh: '台阶上步', en: 'Step-up', targetsZh: '股四头肌、臀部', targetsEn: 'Quads, glutes', parts: ['quads', 'glutes'] },
  { id: 'wall-sit', zh: '靠墙静蹲', en: 'Wall Sit', targetsZh: '股四头肌', targetsEn: 'Quads', parts: ['quads'], measure: 'duration' },

  // 腘绳肌
  { id: 'seated-leg-curl', zh: '坐姿腿弯举', en: 'Seated Leg Curl', targetsZh: '腘绳肌', targetsEn: 'Hamstrings', parts: ['hamstrings'] },
  { id: 'lying-leg-curl', zh: '俯卧腿弯举', en: 'Lying Leg Curl', targetsZh: '腘绳肌', targetsEn: 'Hamstrings', parts: ['hamstrings'] },
  { id: 'romanian-deadlift', zh: '罗马尼亚硬拉', en: 'Romanian Deadlift', targetsZh: '腘绳肌、臀部', targetsEn: 'Hamstrings, glutes', parts: ['hamstrings', 'glutes'] },
  { id: 'stiff-leg-deadlift', zh: '直腿硬拉', en: 'Stiff-leg Deadlift', targetsZh: '腘绳肌', targetsEn: 'Hamstrings', parts: ['hamstrings'] },
  { id: 'single-leg-rdl', zh: '单腿罗马尼亚硬拉', en: 'Single-leg RDL', targetsZh: '腘绳肌、臀部', targetsEn: 'Hamstrings, glutes', parts: ['hamstrings', 'glutes'] },
  { id: 'nordic-hamstring-curl', zh: '北欧腿弯举', en: 'Nordic Hamstring Curl', targetsZh: '腘绳肌', targetsEn: 'Hamstrings', parts: ['hamstrings'] },

  // 臀部
  { id: 'barbell-hip-thrust', zh: '杠铃臀推', en: 'Barbell Hip Thrust', targetsZh: '臀大肌', targetsEn: 'Gluteus maximus', parts: ['glutes'] },
  { id: 'glute-bridge', zh: '臀桥', en: 'Glute Bridge', targetsZh: '臀大肌', targetsEn: 'Gluteus maximus', parts: ['glutes'] },
  { id: 'cable-glute-kickback', zh: '绳索后踢腿', en: 'Cable Glute Kickback', targetsZh: '臀大肌', targetsEn: 'Gluteus maximus', parts: ['glutes'] },
  { id: 'hip-abduction-machine', zh: '髋外展机', en: 'Hip Abduction Machine', targetsZh: '臀中肌、臀小肌', targetsEn: 'Gluteus medius & minimus', parts: ['glutes', 'hip_abductors'] },
  { id: 'banded-lateral-walk', zh: '弹力带侧向行走', en: 'Banded Lateral Walk', targetsZh: '臀中肌', targetsEn: 'Gluteus medius', parts: ['glutes', 'hip_abductors'] },
  { id: 'squat', zh: '深蹲', en: 'Squat', targetsZh: '臀大肌', targetsEn: 'Gluteus maximus', parts: ['glutes'] },
  { id: 'single-leg-glute-bridge', zh: '单腿臀桥', en: 'Single-leg Glute Bridge', targetsZh: '臀大肌', targetsEn: 'Gluteus maximus', parts: ['glutes'] },

  // 小腿
  { id: 'standing-calf-raise', zh: '站姿提踵', en: 'Standing Calf Raise', targetsZh: '腓肠肌', targetsEn: 'Gastrocnemius', parts: ['calves'] },
  { id: 'seated-calf-raise', zh: '坐姿提踵', en: 'Seated Calf Raise', targetsZh: '比目鱼肌', targetsEn: 'Soleus', parts: ['calves'] },
  { id: 'single-leg-calf-raise', zh: '单腿提踵', en: 'Single-leg Calf Raise', targetsZh: '腓肠肌、比目鱼肌', targetsEn: 'Gastrocnemius, soleus', parts: ['calves'] },
  { id: 'leg-press-calf-raise', zh: '腿举机提踵', en: 'Leg Press Calf Raise', targetsZh: '小腿整体', targetsEn: 'Calves', parts: ['calves'] },
  { id: 'step-calf-raise', zh: '台阶提踵', en: 'Step Calf Raise', targetsZh: '小腿整体', targetsEn: 'Calves', parts: ['calves'] },

  // 髋内收肌群
  { id: 'hip-adduction-machine', zh: '髋内收机', en: 'Hip Adduction Machine', targetsZh: '大腿内收肌', targetsEn: 'Hip adductors', parts: ['adductors'] },
  { id: 'cable-hip-adduction', zh: '绳索髋内收', en: 'Cable Hip Adduction', targetsZh: '大腿内收肌', targetsEn: 'Hip adductors', parts: ['adductors'] },
  { id: 'copenhagen-plank', zh: '哥本哈根平板支撑', en: 'Copenhagen Plank', targetsZh: '内收肌', targetsEn: 'Adductors', parts: ['adductors'], measure: 'duration' },
  { id: 'side-lying-hip-adduction', zh: '侧卧夹腿', en: 'Side-lying Hip Adduction', targetsZh: '内收肌', targetsEn: 'Adductors', parts: ['adductors'] },

  // 腹直肌
  { id: 'crunch', zh: '卷腹', en: 'Crunch', targetsZh: '腹直肌', targetsEn: 'Rectus abdominis', parts: ['abs'] },
  { id: 'sit-up', zh: '仰卧起坐', en: 'Sit-up', targetsZh: '腹直肌、髋屈肌', targetsEn: 'Rectus abdominis, hip flexors', parts: ['abs', 'hip_flexors'] },
  { id: 'hanging-leg-raise', zh: '悬垂举腿', en: 'Hanging Leg Raise', targetsZh: '腹直肌、髋屈肌', targetsEn: 'Rectus abdominis, hip flexors', parts: ['abs', 'hip_flexors'] },
  { id: 'reverse-crunch', zh: '反向卷腹', en: 'Reverse Crunch', targetsZh: '腹直肌', targetsEn: 'Rectus abdominis', parts: ['abs'] },
  { id: 'ab-wheel-rollout', zh: '健腹轮', en: 'Ab Wheel Rollout', targetsZh: '腹直肌、核心', targetsEn: 'Rectus abdominis, core', parts: ['abs'] },
  { id: 'machine-crunch', zh: '器械卷腹', en: 'Machine Crunch', targetsZh: '腹直肌', targetsEn: 'Rectus abdominis', parts: ['abs'] },

  // 腹斜肌
  { id: 'russian-twist', zh: '俄罗斯转体', en: 'Russian Twist', targetsZh: '腹斜肌', targetsEn: 'Obliques', parts: ['obliques'] },
  { id: 'side-plank', zh: '侧平板支撑', en: 'Side Plank', targetsZh: '腹斜肌', targetsEn: 'Obliques', parts: ['obliques'], measure: 'duration' },
  { id: 'cable-woodchopper', zh: '绳索伐木', en: 'Cable Woodchopper', targetsZh: '腹斜肌', targetsEn: 'Obliques', parts: ['obliques'] },
  { id: 'side-crunch', zh: '侧向卷腹', en: 'Side Crunch', targetsZh: '腹斜肌', targetsEn: 'Obliques', parts: ['obliques'] },
  { id: 'suitcase-carry', zh: '单侧农夫行走', en: 'Suitcase Carry', targetsZh: '腹斜肌、核心', targetsEn: 'Obliques, core', parts: ['obliques'] },

  // 深层核心与腰背
  { id: 'plank', zh: '平板支撑', en: 'Plank', targetsZh: '腹横肌、核心', targetsEn: 'Transverse abdominis, core', parts: ['deep_core'], measure: 'duration' },
  { id: 'dead-bug', zh: '死虫式', en: 'Dead Bug', targetsZh: '腹横肌、核心', targetsEn: 'Transverse abdominis, core', parts: ['deep_core'] },
  { id: 'bird-dog', zh: '鸟狗式', en: 'Bird Dog', targetsZh: '核心、竖脊肌', targetsEn: 'Core, erector spinae', parts: ['deep_core', 'erectors'] },
  { id: 'back-extension', zh: '腰背伸展', en: 'Back Extension', targetsZh: '竖脊肌', targetsEn: 'Erector spinae', parts: ['deep_core', 'erectors'] },
  { id: 'superman', zh: '超人式', en: 'Superman', targetsZh: '竖脊肌', targetsEn: 'Erector spinae', parts: ['deep_core', 'erectors'] },
  { id: 'pallof-press', zh: '帕洛夫推举', en: 'Pallof Press', targetsZh: '核心抗旋转', targetsEn: 'Anti-rotation core', parts: ['deep_core'] },

  // 功能性训练
  { id: 'banded-hip-flexion', zh: '弹力带髋屈', en: 'Banded Hip Flexion', targetsZh: '髋屈肌', targetsEn: 'Hip flexors', parts: ['hip_flexors'] },
  { id: 'tibialis-raise', zh: '胫骨前肌抬脚', en: 'Tibialis Raise', targetsZh: '胫骨前肌', targetsEn: 'Tibialis anterior', parts: ['tibialis'] },
  { id: 'wall-dorsiflexion', zh: '靠墙勾脚', en: 'Wall Dorsiflexion', targetsZh: '胫骨前肌', targetsEn: 'Tibialis anterior', parts: ['tibialis'] },
  { id: 'banded-external-rotation', zh: '弹力带外旋', en: 'Banded External Rotation', targetsZh: '肩袖', targetsEn: 'Rotator cuff', parts: ['rotator_cuff'] },
  { id: 'cable-external-rotation', zh: '绳索外旋', en: 'Cable External Rotation', targetsZh: '肩袖', targetsEn: 'Rotator cuff', parts: ['rotator_cuff'] },
  { id: 'shrug', zh: '耸肩', en: 'Shrug', targetsZh: '斜方肌', targetsEn: 'Trapezius', parts: ['traps'] },
  { id: 'deadlift', zh: '硬拉', en: 'Deadlift', targetsZh: '竖脊肌', targetsEn: 'Erector spinae', parts: ['erectors'] },
];

export function exercisesForPart(part: StrengthBodyPart): GymExerciseDef[] {
  return GYM_EXERCISES.filter((exercise) => exercise.parts.includes(part));
}

const BY_NAME = new Map<string, GymExerciseDef>();
for (const exercise of GYM_EXERCISES) {
  BY_NAME.set(exercise.zh, exercise);
  BY_NAME.set(exercise.en, exercise);
}

export function findGymExercise(name: string): GymExerciseDef | undefined {
  return BY_NAME.get(name.trim());
}

export function exerciseName(exercise: GymExerciseDef, language: string): string {
  return language.startsWith('en') ? exercise.en : exercise.zh;
}
