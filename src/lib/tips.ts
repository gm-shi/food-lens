import type { Lang } from '../i18n';
import type { Goal } from './settings';
import type { Trimester } from './targets';

/** One calm line per trimester, drawn from Eat for Health / NSW Health pregnancy guidance. */
export const TIPS: Record<Lang, Record<Trimester, string>> = {
  zh: {
    1: '孕早期重点是叶酸和碘：通常会建议补充叶酸和碘，具体听医生或助产士的；多吃绿叶菜、豆类和全谷物。恶心时少量多餐。',
    2: '孕中期重点是铁和钙：瘦红肉、豆类配维生素C食物帮助吸铁；每天两到三份奶制品或钙强化豆奶。',
    3: '孕晚期重点是铁、钙和 omega-3：每周两三份低汞鱼（三文鱼、沙丁鱼），多吃蔬果全谷物保证纤维。',
  },
  en: {
    1: 'First trimester: folate and iodine come first. Folic acid and iodine supplements are usually recommended; ask your doctor or midwife. Leafy greens, legumes and wholegrains help too, and small frequent meals ease nausea.',
    2: 'Second trimester: iron and calcium. Lean red meat or legumes with a vitamin C food helps iron absorb; two to three serves of dairy or calcium-fortified soy a day.',
    3: 'Third trimester: iron, calcium and omega-3. Two or three serves a week of low-mercury fish such as salmon or sardines, with plenty of vegetables, fruit and wholegrains for fibre.',
  },
};

/**
 * One calm line per goal in health mode, from the Australian Dietary Guidelines, the Australian Institute of Sport's
 * protein advice (15-30 g at each meal or snack) and the 24-hour movement guidelines for adults.
 */
export const HEALTH_TIPS: Record<Lang, Record<Goal, string>> = {
  zh: {
    lose: '减脂期先保证蛋白质和膳食纤维：每餐有一份瘦肉、鱼、蛋、豆制品或奶，配大量蔬菜；含糖饮料和零食最容易超出能量。',
    maintain: '每天吃够五大类食物：蔬菜和豆类、水果、全谷物、瘦肉鱼蛋豆、奶制品；少吃饱和脂肪、添加盐和添加糖多的食物。',
    gain: '增肌期把蛋白质分到每一餐：每餐或加餐 15–30 g，训练后那一餐别落下；每周至少两天做力量训练。',
  },
  en: {
    lose: 'While losing fat, protect protein and fibre first: lean meat, fish, eggs, tofu or dairy at each meal with plenty of vegetables. Sugary drinks and snacks are where energy runs over.',
    maintain: 'Eat from the five food groups every day: vegetables and legumes, fruit, wholegrains, lean meat, fish, eggs or tofu, and dairy. Go easy on foods high in saturated fat, added salt and added sugars.',
    gain: 'To build muscle, spread protein across the day: 15–30 g at each meal or snack, including the one after training, with muscle-strengthening activity on at least two days a week.',
  },
};
