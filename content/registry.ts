// Этот файл создаёт `npm run content:index` (tools/content-index.ts), руками не правится.
// Тест content/registry.test.ts следит, чтобы список совпадал с файлами в content/lessons.
import lesson_abstract_1 from "./lessons/abstract-1.json";
import lesson_abstract_2 from "./lessons/abstract-2.json";
import lesson_abstract_3 from "./lessons/abstract-3.json";
import lesson_abstract_4 from "./lessons/abstract-4.json";
import lesson_adverbs_1 from "./lessons/adverbs-1.json";
import lesson_adverbs_2 from "./lessons/adverbs-2.json";
import lesson_adverbs_3 from "./lessons/adverbs-3.json";
import lesson_adverbs_4 from "./lessons/adverbs-4.json";
import lesson_alphabet_1 from "./lessons/alphabet-1.json";
import lesson_alphabet_2 from "./lessons/alphabet-2.json";
import lesson_alphabet_3 from "./lessons/alphabet-3.json";
import lesson_alphabet_4 from "./lessons/alphabet-4.json";
import lesson_alphabet_5 from "./lessons/alphabet-5.json";
import lesson_alphabet_6 from "./lessons/alphabet-6.json";
import lesson_animals_1 from "./lessons/animals-1.json";
import lesson_animals_2 from "./lessons/animals-2.json";
import lesson_around_1 from "./lessons/around-1.json";
import lesson_around_2 from "./lessons/around-2.json";
import lesson_around_3 from "./lessons/around-3.json";
import lesson_around_4 from "./lessons/around-4.json";
import lesson_assess_1 from "./lessons/assess-1.json";
import lesson_body_1 from "./lessons/body-1.json";
import lesson_body_2 from "./lessons/body-2.json";
import lesson_body_3 from "./lessons/body-3.json";
import lesson_body_4 from "./lessons/body-4.json";
import lesson_body_5 from "./lessons/body-5.json";
import lesson_body_6 from "./lessons/body-6.json";
import lesson_city_1 from "./lessons/city-1.json";
import lesson_city_2 from "./lessons/city-2.json";
import lesson_city_3 from "./lessons/city-3.json";
import lesson_city_4 from "./lessons/city-4.json";
import lesson_city_5 from "./lessons/city-5.json";
import lesson_city_6 from "./lessons/city-6.json";
import lesson_clinic_1 from "./lessons/clinic-1.json";
import lesson_clothes_1 from "./lessons/clothes-1.json";
import lesson_clothes_2 from "./lessons/clothes-2.json";
import lesson_clothes_3 from "./lessons/clothes-3.json";
import lesson_colors_1 from "./lessons/colors-1.json";
import lesson_colors_2 from "./lessons/colors-2.json";
import lesson_colors_3 from "./lessons/colors-3.json";
import lesson_connectors_1 from "./lessons/connectors-1.json";
import lesson_connectors_2 from "./lessons/connectors-2.json";
import lesson_connectors_3 from "./lessons/connectors-3.json";
import lesson_connectors_4 from "./lessons/connectors-4.json";
import lesson_countries_1 from "./lessons/countries-1.json";
import lesson_countries_2 from "./lessons/countries-2.json";
import lesson_family_1 from "./lessons/family-1.json";
import lesson_family_2 from "./lessons/family-2.json";
import lesson_family_3 from "./lessons/family-3.json";
import lesson_family_4 from "./lessons/family-4.json";
import lesson_family_5 from "./lessons/family-5.json";
import lesson_family_6 from "./lessons/family-6.json";
import lesson_feelings_1 from "./lessons/feelings-1.json";
import lesson_feelings_2 from "./lessons/feelings-2.json";
import lesson_food_1 from "./lessons/food-1.json";
import lesson_food_2 from "./lessons/food-2.json";
import lesson_food_3 from "./lessons/food-3.json";
import lesson_food_4 from "./lessons/food-4.json";
import lesson_food_5 from "./lessons/food-5.json";
import lesson_food_6 from "./lessons/food-6.json";
import lesson_food_7 from "./lessons/food-7.json";
import lesson_food_8 from "./lessons/food-8.json";
import lesson_gov_1 from "./lessons/gov-1.json";
import lesson_gov_2 from "./lessons/gov-2.json";
import lesson_gov_3 from "./lessons/gov-3.json";
import lesson_gov_4 from "./lessons/gov-4.json";
import lesson_hifil_1 from "./lessons/hifil-1.json";
import lesson_hifil_2 from "./lessons/hifil-2.json";
import lesson_hifil_3 from "./lessons/hifil-3.json";
import lesson_hifil_4 from "./lessons/hifil-4.json";
import lesson_hifil_5 from "./lessons/hifil-5.json";
import lesson_hifil_6 from "./lessons/hifil-6.json";
import lesson_hifil_7 from "./lessons/hifil-7.json";
import lesson_hifil_8 from "./lessons/hifil-8.json";
import lesson_hitpael_1 from "./lessons/hitpael-1.json";
import lesson_hitpael_2 from "./lessons/hitpael-2.json";
import lesson_hitpael_3 from "./lessons/hitpael-3.json";
import lesson_hitpael_4 from "./lessons/hitpael-4.json";
import lesson_hitpael_5 from "./lessons/hitpael-5.json";
import lesson_hitpael_6 from "./lessons/hitpael-6.json";
import lesson_hitpael_7 from "./lessons/hitpael-7.json";
import lesson_holidays_1 from "./lessons/holidays-1.json";
import lesson_holidays_2 from "./lessons/holidays-2.json";
import lesson_holidays_3 from "./lessons/holidays-3.json";
import lesson_home_1 from "./lessons/home-1.json";
import lesson_home_2 from "./lessons/home-2.json";
import lesson_home_3 from "./lessons/home-3.json";
import lesson_home_4 from "./lessons/home-4.json";
import lesson_home_5 from "./lessons/home-5.json";
import lesson_home_6 from "./lessons/home-6.json";
import lesson_leisure_1 from "./lessons/leisure-1.json";
import lesson_leisure_2 from "./lessons/leisure-2.json";
import lesson_leisure_3 from "./lessons/leisure-3.json";
import lesson_leisure_4 from "./lessons/leisure-4.json";
import lesson_looks_1 from "./lessons/looks-1.json";
import lesson_looks_2 from "./lessons/looks-2.json";
import lesson_mood_1 from "./lessons/mood-1.json";
import lesson_mood_2 from "./lessons/mood-2.json";
import lesson_mood_3 from "./lessons/mood-3.json";
import lesson_mood_4 from "./lessons/mood-4.json";
import lesson_nationalities_1 from "./lessons/nationalities-1.json";
import lesson_nationalities_2 from "./lessons/nationalities-2.json";
import lesson_nature_1 from "./lessons/nature-1.json";
import lesson_nature_2 from "./lessons/nature-2.json";
import lesson_nature_3 from "./lessons/nature-3.json";
import lesson_nature_4 from "./lessons/nature-4.json";
import lesson_nature_5 from "./lessons/nature-5.json";
import lesson_nifal_1 from "./lessons/nifal-1.json";
import lesson_nifal_2 from "./lessons/nifal-2.json";
import lesson_nifal_3 from "./lessons/nifal-3.json";
import lesson_nifal_4 from "./lessons/nifal-4.json";
import lesson_nifal_5 from "./lessons/nifal-5.json";
import lesson_numbers_1 from "./lessons/numbers-1.json";
import lesson_numbers_2 from "./lessons/numbers-2.json";
import lesson_numbers_3 from "./lessons/numbers-3.json";
import lesson_numbers_4 from "./lessons/numbers-4.json";
import lesson_numbers_5 from "./lessons/numbers-5.json";
import lesson_numbers_6 from "./lessons/numbers-6.json";
import lesson_numbers_7 from "./lessons/numbers-7.json";
import lesson_paal_1 from "./lessons/paal-1.json";
import lesson_paal_2 from "./lessons/paal-2.json";
import lesson_paal_3 from "./lessons/paal-3.json";
import lesson_paal_4 from "./lessons/paal-4.json";
import lesson_paal_5 from "./lessons/paal-5.json";
import lesson_paal_6 from "./lessons/paal-6.json";
import lesson_paal_7 from "./lessons/paal-7.json";
import lesson_paal_8 from "./lessons/paal-8.json";
import lesson_paal_9 from "./lessons/paal-9.json";
import lesson_paal_10 from "./lessons/paal-10.json";
import lesson_paal_11 from "./lessons/paal-11.json";
import lesson_paal_12 from "./lessons/paal-12.json";
import lesson_phone_1 from "./lessons/phone-1.json";
import lesson_phrases_1 from "./lessons/phrases-1.json";
import lesson_phrases_2 from "./lessons/phrases-2.json";
import lesson_phrases_3 from "./lessons/phrases-3.json";
import lesson_piel_1 from "./lessons/piel-1.json";
import lesson_piel_2 from "./lessons/piel-2.json";
import lesson_piel_3 from "./lessons/piel-3.json";
import lesson_piel_4 from "./lessons/piel-4.json";
import lesson_piel_5 from "./lessons/piel-5.json";
import lesson_piel_6 from "./lessons/piel-6.json";
import lesson_piel_7 from "./lessons/piel-7.json";
import lesson_piel_8 from "./lessons/piel-8.json";
import lesson_piel_9 from "./lessons/piel-9.json";
import lesson_pronouns_1 from "./lessons/pronouns-1.json";
import lesson_pronouns_2 from "./lessons/pronouns-2.json";
import lesson_pronouns_3 from "./lessons/pronouns-3.json";
import lesson_pronouns_4 from "./lessons/pronouns-4.json";
import lesson_qualities_1 from "./lessons/qualities-1.json";
import lesson_qualities_2 from "./lessons/qualities-2.json";
import lesson_qualities_3 from "./lessons/qualities-3.json";
import lesson_qualities_4 from "./lessons/qualities-4.json";
import lesson_qualities_5 from "./lessons/qualities-5.json";
import lesson_shops_1 from "./lessons/shops-1.json";
import lesson_shops_2 from "./lessons/shops-2.json";
import lesson_shops_3 from "./lessons/shops-3.json";
import lesson_shops_4 from "./lessons/shops-4.json";
import lesson_slang_1 from "./lessons/slang-1.json";
import lesson_slang_2 from "./lessons/slang-2.json";
import lesson_study_1 from "./lessons/study-1.json";
import lesson_study_2 from "./lessons/study-2.json";
import lesson_study_3 from "./lessons/study-3.json";
import lesson_study_4 from "./lessons/study-4.json";
import lesson_taste_1 from "./lessons/taste-1.json";
import lesson_taste_2 from "./lessons/taste-2.json";
import lesson_tech_1 from "./lessons/tech-1.json";
import lesson_tech_2 from "./lessons/tech-2.json";
import lesson_tech_3 from "./lessons/tech-3.json";
import lesson_time_1 from "./lessons/time-1.json";
import lesson_time_2 from "./lessons/time-2.json";
import lesson_time_3 from "./lessons/time-3.json";
import lesson_time_4 from "./lessons/time-4.json";
import lesson_time_5 from "./lessons/time-5.json";
import lesson_work_1 from "./lessons/work-1.json";
import lesson_work_2 from "./lessons/work-2.json";
import lesson_work_3 from "./lessons/work-3.json";
import lesson_work_4 from "./lessons/work-4.json";
import lesson_work_5 from "./lessons/work-5.json";
import lesson_work_6 from "./lessons/work-6.json";
import lesson_work_7 from "./lessons/work-7.json";
import lesson_yesno_1 from "./lessons/yesno-1.json";
import lesson_yesno_2 from "./lessons/yesno-2.json";

export const lessonFiles: unknown[] = [
  lesson_abstract_1,
  lesson_abstract_2,
  lesson_abstract_3,
  lesson_abstract_4,
  lesson_adverbs_1,
  lesson_adverbs_2,
  lesson_adverbs_3,
  lesson_adverbs_4,
  lesson_alphabet_1,
  lesson_alphabet_2,
  lesson_alphabet_3,
  lesson_alphabet_4,
  lesson_alphabet_5,
  lesson_alphabet_6,
  lesson_animals_1,
  lesson_animals_2,
  lesson_around_1,
  lesson_around_2,
  lesson_around_3,
  lesson_around_4,
  lesson_assess_1,
  lesson_body_1,
  lesson_body_2,
  lesson_body_3,
  lesson_body_4,
  lesson_body_5,
  lesson_body_6,
  lesson_city_1,
  lesson_city_2,
  lesson_city_3,
  lesson_city_4,
  lesson_city_5,
  lesson_city_6,
  lesson_clinic_1,
  lesson_clothes_1,
  lesson_clothes_2,
  lesson_clothes_3,
  lesson_colors_1,
  lesson_colors_2,
  lesson_colors_3,
  lesson_connectors_1,
  lesson_connectors_2,
  lesson_connectors_3,
  lesson_connectors_4,
  lesson_countries_1,
  lesson_countries_2,
  lesson_family_1,
  lesson_family_2,
  lesson_family_3,
  lesson_family_4,
  lesson_family_5,
  lesson_family_6,
  lesson_feelings_1,
  lesson_feelings_2,
  lesson_food_1,
  lesson_food_2,
  lesson_food_3,
  lesson_food_4,
  lesson_food_5,
  lesson_food_6,
  lesson_food_7,
  lesson_food_8,
  lesson_gov_1,
  lesson_gov_2,
  lesson_gov_3,
  lesson_gov_4,
  lesson_hifil_1,
  lesson_hifil_2,
  lesson_hifil_3,
  lesson_hifil_4,
  lesson_hifil_5,
  lesson_hifil_6,
  lesson_hifil_7,
  lesson_hifil_8,
  lesson_hitpael_1,
  lesson_hitpael_2,
  lesson_hitpael_3,
  lesson_hitpael_4,
  lesson_hitpael_5,
  lesson_hitpael_6,
  lesson_hitpael_7,
  lesson_holidays_1,
  lesson_holidays_2,
  lesson_holidays_3,
  lesson_home_1,
  lesson_home_2,
  lesson_home_3,
  lesson_home_4,
  lesson_home_5,
  lesson_home_6,
  lesson_leisure_1,
  lesson_leisure_2,
  lesson_leisure_3,
  lesson_leisure_4,
  lesson_looks_1,
  lesson_looks_2,
  lesson_mood_1,
  lesson_mood_2,
  lesson_mood_3,
  lesson_mood_4,
  lesson_nationalities_1,
  lesson_nationalities_2,
  lesson_nature_1,
  lesson_nature_2,
  lesson_nature_3,
  lesson_nature_4,
  lesson_nature_5,
  lesson_nifal_1,
  lesson_nifal_2,
  lesson_nifal_3,
  lesson_nifal_4,
  lesson_nifal_5,
  lesson_numbers_1,
  lesson_numbers_2,
  lesson_numbers_3,
  lesson_numbers_4,
  lesson_numbers_5,
  lesson_numbers_6,
  lesson_numbers_7,
  lesson_paal_1,
  lesson_paal_2,
  lesson_paal_3,
  lesson_paal_4,
  lesson_paal_5,
  lesson_paal_6,
  lesson_paal_7,
  lesson_paal_8,
  lesson_paal_9,
  lesson_paal_10,
  lesson_paal_11,
  lesson_paal_12,
  lesson_phone_1,
  lesson_phrases_1,
  lesson_phrases_2,
  lesson_phrases_3,
  lesson_piel_1,
  lesson_piel_2,
  lesson_piel_3,
  lesson_piel_4,
  lesson_piel_5,
  lesson_piel_6,
  lesson_piel_7,
  lesson_piel_8,
  lesson_piel_9,
  lesson_pronouns_1,
  lesson_pronouns_2,
  lesson_pronouns_3,
  lesson_pronouns_4,
  lesson_qualities_1,
  lesson_qualities_2,
  lesson_qualities_3,
  lesson_qualities_4,
  lesson_qualities_5,
  lesson_shops_1,
  lesson_shops_2,
  lesson_shops_3,
  lesson_shops_4,
  lesson_slang_1,
  lesson_slang_2,
  lesson_study_1,
  lesson_study_2,
  lesson_study_3,
  lesson_study_4,
  lesson_taste_1,
  lesson_taste_2,
  lesson_tech_1,
  lesson_tech_2,
  lesson_tech_3,
  lesson_time_1,
  lesson_time_2,
  lesson_time_3,
  lesson_time_4,
  lesson_time_5,
  lesson_work_1,
  lesson_work_2,
  lesson_work_3,
  lesson_work_4,
  lesson_work_5,
  lesson_work_6,
  lesson_work_7,
  lesson_yesno_1,
  lesson_yesno_2,
];
