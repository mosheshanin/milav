-- Глаголы разложены по биньянам (30.12.2026, решение владельца): темы «Слабые корни» и тематические убраны.
-- Id слов не меняются; у прогресса меняется только урок. Отметки «урок сдан» и «урок выучен» за прежние тематические
-- уроки остаются под старыми id: очки и статус не меняются.

UPDATE word_progress SET lesson_id = 'paal-7' WHERE lesson_id = 'weak-1';
UPDATE word_progress SET lesson_id = 'hifil-5' WHERE lesson_id = 'weak-4';
UPDATE word_progress SET lesson_id = 'piel-6' WHERE lesson_id = 'weak-5';
UPDATE word_progress SET lesson_id = 'nifal-4' WHERE lesson_id = 'weak-6';
UPDATE word_progress SET lesson_id = 'paal-8' WHERE lesson_id = 'weak-2';
UPDATE word_progress SET lesson_id = 'paal-9' WHERE lesson_id = 'weak-3';

UPDATE repeat_state SET lesson_id = 'paal-7' WHERE lesson_id = 'weak-1';
UPDATE repeat_state SET lesson_id = 'hifil-5' WHERE lesson_id = 'weak-4';
UPDATE repeat_state SET lesson_id = 'piel-6' WHERE lesson_id = 'weak-5';
UPDATE repeat_state SET lesson_id = 'nifal-4' WHERE lesson_id = 'weak-6';
UPDATE repeat_state SET lesson_id = 'paal-8' WHERE lesson_id = 'weak-2';
UPDATE repeat_state SET lesson_id = 'paal-9' WHERE lesson_id = 'weak-3';

UPDATE content_reviews SET lesson_id = 'paal-7' WHERE lesson_id = 'weak-1';
UPDATE content_reviews SET lesson_id = 'hifil-5' WHERE lesson_id = 'weak-4';
UPDATE content_reviews SET lesson_id = 'piel-6' WHERE lesson_id = 'weak-5';
UPDATE content_reviews SET lesson_id = 'nifal-4' WHERE lesson_id = 'weak-6';
UPDATE content_reviews SET lesson_id = 'paal-8' WHERE lesson_id = 'weak-2';
UPDATE content_reviews SET lesson_id = 'paal-9' WHERE lesson_id = 'weak-3';

UPDATE quiz_attempts SET lesson_id = 'paal-7' WHERE lesson_id = 'weak-1';
UPDATE quiz_attempts SET lesson_id = 'hifil-5' WHERE lesson_id = 'weak-4';
UPDATE quiz_attempts SET lesson_id = 'piel-6' WHERE lesson_id = 'weak-5';
UPDATE quiz_attempts SET lesson_id = 'nifal-4' WHERE lesson_id = 'weak-6';
UPDATE quiz_attempts SET lesson_id = 'paal-8' WHERE lesson_id = 'weak-2';
UPDATE quiz_attempts SET lesson_id = 'paal-9' WHERE lesson_id = 'weak-3';

UPDATE lesson_passed SET lesson_id = 'paal-7' WHERE lesson_id = 'weak-1';
UPDATE lesson_passed SET lesson_id = 'hifil-5' WHERE lesson_id = 'weak-4';
UPDATE lesson_passed SET lesson_id = 'piel-6' WHERE lesson_id = 'weak-5';
UPDATE lesson_passed SET lesson_id = 'nifal-4' WHERE lesson_id = 'weak-6';
UPDATE lesson_passed SET lesson_id = 'paal-8' WHERE lesson_id = 'weak-2';
UPDATE lesson_passed SET lesson_id = 'paal-9' WHERE lesson_id = 'weak-3';

UPDATE lesson_learned SET lesson_id = 'paal-7' WHERE lesson_id = 'weak-1';
UPDATE lesson_learned SET lesson_id = 'hifil-5' WHERE lesson_id = 'weak-4';
UPDATE lesson_learned SET lesson_id = 'piel-6' WHERE lesson_id = 'weak-5';
UPDATE lesson_learned SET lesson_id = 'nifal-4' WHERE lesson_id = 'weak-6';
UPDATE lesson_learned SET lesson_id = 'paal-8' WHERE lesson_id = 'weak-2';
UPDATE lesson_learned SET lesson_id = 'paal-9' WHERE lesson_id = 'weak-3';

UPDATE word_progress SET lesson_id = 'hifil-6' WHERE word_id IN ('comms-1-type', 'comms-1-download', 'comms-1-upload', 'comms-1-charge', 'comms-1-install', 'kitchen-1-boil');
UPDATE word_progress SET lesson_id = 'hifil-7' WHERE word_id IN ('jobs-1-employ', 'jobs-1-earn', 'jobs-1-submit', 'jobs-1-succeed', 'money-1-exchange', 'money-1-return', 'money-1-deposit', 'money-1-add', 'motion-1-take-off');
UPDATE word_progress SET lesson_id = 'hifil-8' WHERE word_id IN ('speech-1-believe', 'speech-1-decide', 'speech-1-promise', 'speech-1-inform', 'speech-1-warn', 'speech-2-appreciate', 'speech-2-compare', 'speech-2-conclude');
UPDATE word_progress SET lesson_id = 'hitpael-5' WHERE word_id IN ('morning-1-wake', 'morning-1-shower', 'morning-1-shave', 'morning-1-makeup', 'morning-1-getready', 'morning-1-exercise', 'morning-1-comb', 'morning-1-dry', 'motion-1-turn-around');
UPDATE word_progress SET lesson_id = 'hitpael-6' WHERE word_id IN ('emotions-1-miss', 'emotions-1-ashamed', 'emotions-1-nervous', 'emotions-1-bored', 'emotions-1-disappoint');
UPDATE word_progress SET lesson_id = 'hitpael-7' WHERE word_id IN ('jobs-1-accepted', 'jobs-1-resign', 'speech-1-argue', 'speech-1-complain', 'speech-2-focus', 'speech-2-mean', 'speech-2-consult');
UPDATE word_progress SET lesson_id = 'nifal-5' WHERE word_id IN ('emotions-1-calm');
UPDATE word_progress SET lesson_id = 'paal-10' WHERE word_id IN ('kitchen-1-bake', 'kitchen-1-toast', 'kitchen-1-grill', 'kitchen-1-pour', 'kitchen-1-grind', 'kitchen-1-chop', 'money-1-measure', 'money-1-pack', 'money-1-withdraw', 'money-1-sign');
UPDATE word_progress SET lesson_id = 'paal-11' WHERE word_id IN ('motion-1-fly', 'motion-1-swim', 'motion-1-pass', 'motion-1-stop', 'motion-1-turn', 'motion-1-cross', 'motion-1-land');
UPDATE word_progress SET lesson_id = 'paal-12' WHERE word_id IN ('emotions-1-glad', 'emotions-1-cry', 'emotions-1-hate', 'speech-1-answer', 'speech-2-weigh', 'jobs-1-postpone', 'money-1-save');
UPDATE word_progress SET lesson_id = 'piel-7' WHERE word_id IN ('comms-1-update', 'comms-1-connect', 'comms-1-disconnect', 'comms-1-share', 'comms-1-attach', 'jobs-1-publish', 'jobs-1-report', 'jobs-1-recruit');
UPDATE word_progress SET lesson_id = 'piel-8' WHERE word_id IN ('kitchen-1-fry', 'kitchen-1-mix', 'kitchen-1-warm', 'morning-1-brush', 'morning-1-hurry', 'money-1-waste', 'motion-1-climb');
UPDATE word_progress SET lesson_id = 'piel-9' WHERE word_id IN ('emotions-1-comfort', 'speech-1-describe', 'speech-1-persuade', 'speech-2-imagine', 'speech-2-guess', 'speech-2-plan');

UPDATE repeat_state SET lesson_id = 'hifil-6' WHERE word_id IN ('comms-1-type', 'comms-1-download', 'comms-1-upload', 'comms-1-charge', 'comms-1-install', 'kitchen-1-boil');
UPDATE repeat_state SET lesson_id = 'hifil-7' WHERE word_id IN ('jobs-1-employ', 'jobs-1-earn', 'jobs-1-submit', 'jobs-1-succeed', 'money-1-exchange', 'money-1-return', 'money-1-deposit', 'money-1-add', 'motion-1-take-off');
UPDATE repeat_state SET lesson_id = 'hifil-8' WHERE word_id IN ('speech-1-believe', 'speech-1-decide', 'speech-1-promise', 'speech-1-inform', 'speech-1-warn', 'speech-2-appreciate', 'speech-2-compare', 'speech-2-conclude');
UPDATE repeat_state SET lesson_id = 'hitpael-5' WHERE word_id IN ('morning-1-wake', 'morning-1-shower', 'morning-1-shave', 'morning-1-makeup', 'morning-1-getready', 'morning-1-exercise', 'morning-1-comb', 'morning-1-dry', 'motion-1-turn-around');
UPDATE repeat_state SET lesson_id = 'hitpael-6' WHERE word_id IN ('emotions-1-miss', 'emotions-1-ashamed', 'emotions-1-nervous', 'emotions-1-bored', 'emotions-1-disappoint');
UPDATE repeat_state SET lesson_id = 'hitpael-7' WHERE word_id IN ('jobs-1-accepted', 'jobs-1-resign', 'speech-1-argue', 'speech-1-complain', 'speech-2-focus', 'speech-2-mean', 'speech-2-consult');
UPDATE repeat_state SET lesson_id = 'nifal-5' WHERE word_id IN ('emotions-1-calm');
UPDATE repeat_state SET lesson_id = 'paal-10' WHERE word_id IN ('kitchen-1-bake', 'kitchen-1-toast', 'kitchen-1-grill', 'kitchen-1-pour', 'kitchen-1-grind', 'kitchen-1-chop', 'money-1-measure', 'money-1-pack', 'money-1-withdraw', 'money-1-sign');
UPDATE repeat_state SET lesson_id = 'paal-11' WHERE word_id IN ('motion-1-fly', 'motion-1-swim', 'motion-1-pass', 'motion-1-stop', 'motion-1-turn', 'motion-1-cross', 'motion-1-land');
UPDATE repeat_state SET lesson_id = 'paal-12' WHERE word_id IN ('emotions-1-glad', 'emotions-1-cry', 'emotions-1-hate', 'speech-1-answer', 'speech-2-weigh', 'jobs-1-postpone', 'money-1-save');
UPDATE repeat_state SET lesson_id = 'piel-7' WHERE word_id IN ('comms-1-update', 'comms-1-connect', 'comms-1-disconnect', 'comms-1-share', 'comms-1-attach', 'jobs-1-publish', 'jobs-1-report', 'jobs-1-recruit');
UPDATE repeat_state SET lesson_id = 'piel-8' WHERE word_id IN ('kitchen-1-fry', 'kitchen-1-mix', 'kitchen-1-warm', 'morning-1-brush', 'morning-1-hurry', 'money-1-waste', 'motion-1-climb');
UPDATE repeat_state SET lesson_id = 'piel-9' WHERE word_id IN ('emotions-1-comfort', 'speech-1-describe', 'speech-1-persuade', 'speech-2-imagine', 'speech-2-guess', 'speech-2-plan');

UPDATE content_reviews SET lesson_id = 'hifil-6' WHERE item_id IN ('comms-1-type', 'comms-1-download', 'comms-1-upload', 'comms-1-charge', 'comms-1-install', 'kitchen-1-boil');
UPDATE content_reviews SET lesson_id = 'hifil-7' WHERE item_id IN ('jobs-1-employ', 'jobs-1-earn', 'jobs-1-submit', 'jobs-1-succeed', 'money-1-exchange', 'money-1-return', 'money-1-deposit', 'money-1-add', 'motion-1-take-off');
UPDATE content_reviews SET lesson_id = 'hifil-8' WHERE item_id IN ('speech-1-believe', 'speech-1-decide', 'speech-1-promise', 'speech-1-inform', 'speech-1-warn', 'speech-2-appreciate', 'speech-2-compare', 'speech-2-conclude');
UPDATE content_reviews SET lesson_id = 'hitpael-5' WHERE item_id IN ('morning-1-wake', 'morning-1-shower', 'morning-1-shave', 'morning-1-makeup', 'morning-1-getready', 'morning-1-exercise', 'morning-1-comb', 'morning-1-dry', 'motion-1-turn-around');
UPDATE content_reviews SET lesson_id = 'hitpael-6' WHERE item_id IN ('emotions-1-miss', 'emotions-1-ashamed', 'emotions-1-nervous', 'emotions-1-bored', 'emotions-1-disappoint');
UPDATE content_reviews SET lesson_id = 'hitpael-7' WHERE item_id IN ('jobs-1-accepted', 'jobs-1-resign', 'speech-1-argue', 'speech-1-complain', 'speech-2-focus', 'speech-2-mean', 'speech-2-consult');
UPDATE content_reviews SET lesson_id = 'nifal-5' WHERE item_id IN ('emotions-1-calm');
UPDATE content_reviews SET lesson_id = 'paal-10' WHERE item_id IN ('kitchen-1-bake', 'kitchen-1-toast', 'kitchen-1-grill', 'kitchen-1-pour', 'kitchen-1-grind', 'kitchen-1-chop', 'money-1-measure', 'money-1-pack', 'money-1-withdraw', 'money-1-sign');
UPDATE content_reviews SET lesson_id = 'paal-11' WHERE item_id IN ('motion-1-fly', 'motion-1-swim', 'motion-1-pass', 'motion-1-stop', 'motion-1-turn', 'motion-1-cross', 'motion-1-land');
UPDATE content_reviews SET lesson_id = 'paal-12' WHERE item_id IN ('emotions-1-glad', 'emotions-1-cry', 'emotions-1-hate', 'speech-1-answer', 'speech-2-weigh', 'jobs-1-postpone', 'money-1-save');
UPDATE content_reviews SET lesson_id = 'piel-7' WHERE item_id IN ('comms-1-update', 'comms-1-connect', 'comms-1-disconnect', 'comms-1-share', 'comms-1-attach', 'jobs-1-publish', 'jobs-1-report', 'jobs-1-recruit');
UPDATE content_reviews SET lesson_id = 'piel-8' WHERE item_id IN ('kitchen-1-fry', 'kitchen-1-mix', 'kitchen-1-warm', 'morning-1-brush', 'morning-1-hurry', 'money-1-waste', 'motion-1-climb');
UPDATE content_reviews SET lesson_id = 'piel-9' WHERE item_id IN ('emotions-1-comfort', 'speech-1-describe', 'speech-1-persuade', 'speech-2-imagine', 'speech-2-guess', 'speech-2-plan');

DELETE FROM quiz_sessions WHERE lesson_id IN ('comms-1', 'emotions-1', 'jobs-1', 'kitchen-1', 'money-1', 'morning-1', 'motion-1', 'speech-1', 'speech-2', 'weak-1', 'weak-2', 'weak-3', 'weak-4', 'weak-5', 'weak-6');

-- Темы «Хифъиль», «Хитпаэль» и «Нифъаль» стали длинными (пять уроков и больше): их бейджи эпические, 100 очков вместо 30.
UPDATE user_stats SET badge_points = badge_points + 70 * (
  SELECT COUNT(*) FROM user_badges b WHERE b.user_id = user_stats.user_id AND b.badge_id IN ('topic-hifil', 'topic-hitpael', 'topic-nifal')
);

DELETE FROM board_snapshots;
