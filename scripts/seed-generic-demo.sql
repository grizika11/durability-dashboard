-- Local demo reset for the Durability program builder.
--
-- DESTRUCTIVE, LOCAL ONLY: this removes the Test Org's existing program-builder
-- data and replaces it with generic, non-proprietary sample content. The guard
-- below requires the local bootstrap identities (`Test Org` and
-- `admin@test.local`) so this cannot silently target a normal hosted org.
--
-- Run against the local Supabase Docker database:
--   docker cp scripts/seed-generic-demo.sql supabase_db_durability:/tmp/seed-generic-demo.sql
--   docker exec supabase_db_durability psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/seed-generic-demo.sql

BEGIN;

DO $demo$
DECLARE
  v_org_id uuid;
  v_admin_id uuid;
  v_all_athletes uuid[];
  v_demo_athletes uuid[];
  v_program_id integer;
  v_week_id integer;
  v_workout_id integer;
  v_block_id integer;
  v_movement_id integer;
  v_block_type_id integer;
  v_program_index integer;
  v_day_index integer;
  v_definition_index integer;
  v_block_order integer;
  v_item_order integer;
  v_athlete_index integer;
  v_block jsonb;
  v_item jsonb;
  v_blocks jsonb;
  v_item_name text;
  v_is_duration boolean;
  v_sets integer;
  v_target integer;
  v_rest integer;
  v_program_name text;
  v_program_description text;
  v_source_program_id text;
  v_canonical jsonb;

  v_program_descriptions text[] := ARRAY[
    'A five-day bodyweight foundation with clear warm-ups, paired strength work, and cooldowns.',
    'A five-day upper/lower rotation using simple movements and repeatable supersets.',
    'A five-day core and conditioning plan built for a clear calendar-builder demonstration.',
    'A five-day beginner-friendly movement plan with balance, mobility, and low-impact strength.',
    'A five-day balanced fitness plan combining strength, stability, conditioning, and recovery.'
  ];

  v_workout_titles text[] := ARRAY[
    'Day 1 - Push and Core',
    'Day 2 - Squat and Glutes',
    'Day 3 - Lunge and Stability',
    'Day 4 - Total Body Basics',
    'Day 5 - Conditioning Finish',
    'Day 1 - Upper Body Base',
    'Day 2 - Lower Body Base',
    'Day 3 - Pull and Core',
    'Day 4 - Single-Leg Strength',
    'Day 5 - Full-Body Strength',
    'Day 1 - Core Control',
    'Day 2 - Cardio Intervals',
    'Day 3 - Posterior Chain',
    'Day 4 - Athletic Movement',
    'Day 5 - Recovery Flow',
    'Day 1 - Balance Basics',
    'Day 2 - Bodyweight Strength',
    'Day 3 - Mobility and Control',
    'Day 4 - Low-Impact Cardio',
    'Day 5 - Full-Body Basics',
    'Day 1 - Performance Prep',
    'Day 2 - Strength Endurance',
    'Day 3 - Agility and Core',
    'Day 4 - Power and Stability',
    'Day 5 - Weekly Challenge'
  ];

  v_primary_one text[] := ARRAY[
    'Push-Up', 'Bodyweight Squat', 'Reverse Lunge', 'Push-Up', 'Mountain Climber',
    'Incline Push-Up', 'Bodyweight Squat', 'Pull-Up', 'Step-Up', 'Push-Up',
    'Dead Bug', 'High Knees', 'Hip Hinge', 'Skater Step', 'Bird Dog',
    'Chair Squat', 'Push-Up', 'Reverse Lunge', 'March in Place', 'Glute Bridge',
    'Squat Jump', 'Reverse Lunge', 'Lateral Shuffle', 'Broad Jump', 'Burpee'
  ];

  v_primary_two text[] := ARRAY[
    'Sit-Up', 'Glute Bridge', 'Bird Dog', 'Bodyweight Squat', 'Plank',
    'Superman', 'Calf Raise', 'Dead Bug', 'Side Plank', 'Reverse Lunge',
    'Glute Bridge', 'Mountain Climber', 'Superman', 'Shoulder Tap', 'Side Plank',
    'Wall Push-Up', 'Bodyweight Squat', 'Inchworm', 'Step-Up', 'Plank',
    'Push-Up', 'Mountain Climber', 'Dead Bug', 'Side Plank', 'Sit-Up'
  ];

  v_secondary_one text[] := ARRAY[
    'Shoulder Tap', 'Wall Sit', 'Glute Bridge', 'Mountain Climber', 'Bodyweight Squat',
    'Pike Push-Up', 'Reverse Lunge', 'Superman', 'Single-Leg Glute Bridge', 'Glute Bridge',
    'Side Plank', 'Bodyweight Squat', 'Reverse Lunge', 'Squat Jump', 'Cat-Cow',
    'Glute Bridge', 'Reverse Lunge', 'Bodyweight Squat', 'Wall Push-Up', 'Calf Raise',
    'Squat Jump', 'Step-Up', 'Skater Step', 'Broad Jump', 'Mountain Climber'
  ];

  v_secondary_two text[] := ARRAY[
    'Plank', 'Dead Bug', 'Side Plank', 'Dead Bug', 'Sit-Up',
    'Shoulder Tap', 'Wall Sit', 'Plank', 'Calf Raise', 'Shoulder Tap',
    'Superman', 'Plank', 'Bird Dog', 'Plank', 'Deep Breathing',
    'Bird Dog', 'Sit-Up', 'Dead Bug', 'March in Place', 'Bird Dog',
    'Plank', 'Shoulder Tap', 'Side Plank', 'Dead Bug', 'Bodyweight Squat'
  ];
BEGIN
  SELECT o.id
  INTO v_org_id
  FROM public.organizations o
  WHERE o.name = 'Test Org';

  SELECT p.id
  INTO v_admin_id
  FROM public.profiles p
  WHERE p.email = 'admin@test.local'
    AND p.organization_id = v_org_id
    AND p.account_type = 'organization'
    AND p.organization_role = 'admin';

  IF v_org_id IS NULL OR v_admin_id IS NULL THEN
    RAISE EXCEPTION 'LOCAL_DEMO_GUARD: Test Org/admin@test.local bootstrap identities were not found';
  END IF;

  -- Resolve the exact local programs before deleting their ownership sidecars.
  CREATE TEMP TABLE demo_program_ids ON COMMIT DROP AS
  SELECT DISTINCT p.id
  FROM public.programs p
  LEFT JOIN public.program_imports pi ON pi.program_id = p.id
  LEFT JOIN public.program_builder_drafts d ON d.published_program_id = p.id
  WHERE pi.organization_id = v_org_id
     OR d.organization_id = v_org_id
     OR p.created_by = v_admin_id::text;

  DELETE FROM public.program_builder_drafts
  WHERE organization_id = v_org_id;

  DELETE FROM public.programs p
  USING demo_program_ids doomed
  WHERE p.id = doomed.id;

  -- Program deletion removes calendar links, but movement blocks are reusable
  -- entities and therefore remain. Remove only blocks that no workout uses.
  DELETE FROM public.movement_blocks mb
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.program_workout_blocks pwb
    WHERE pwb.movement_block_id = mb.id
  );

  -- With old blocks gone, remove the now-unreferenced program exercise corpus.
  -- Assessment movements (when present) are intentionally preserved.
  DELETE FROM public.movements m
  WHERE COALESCE(m.is_assessment, false) = false
    AND NOT EXISTS (
      SELECT 1
      FROM public.movement_block_items mbi
      WHERE mbi.movement_id = m.id
    );

  -- Keep five existing local auth identities intact, but present a clean five-
  -- athlete demo roster. Extra test profiles are detached rather than deleted.
  SELECT array_agg(p.id ORDER BY CASE WHEN p.email = 'athlete@test.local' THEN 0 ELSE 1 END, p.created_at, p.id)
  INTO v_all_athletes
  FROM public.profiles p
  WHERE p.organization_id = v_org_id
    AND p.account_type = 'organization'
    AND p.organization_role = 'user';

  IF COALESCE(array_length(v_all_athletes, 1), 0) < 5 THEN
    RAISE EXCEPTION 'LOCAL_DEMO_GUARD: expected at least five local athlete profiles';
  END IF;

  v_demo_athletes := v_all_athletes[1:5];

  DELETE FROM public.team_members tm
  WHERE tm.profile_id = ANY(v_all_athletes);

  UPDATE public.profiles p
  SET organization_id = NULL,
      organization_role = NULL,
      account_type = 'individual',
      updated_at = now()
  WHERE p.id = ANY(v_all_athletes)
    AND NOT (p.id = ANY(v_demo_athletes));

  FOR v_athlete_index IN 1..5 LOOP
    UPDATE public.profiles
    SET first_name = 'Sample',
        last_name = 'Athlete ' || v_athlete_index,
        grade = (ARRAY['9', '10', '11', '12', 'Adult'])[v_athlete_index],
        account_type = 'organization',
        organization_role = 'user',
        organization_id = v_org_id,
        updated_at = now()
    WHERE id = v_demo_athletes[v_athlete_index];
  END LOOP;

  -- Five programs × five days. Every workout receives a named warm-up, two
  -- useful strength/conditioning blocks, and a named cooldown.
  FOR v_program_index IN 1..5 LOOP
    v_program_name := 'Sample Program ' || v_program_index;
    v_program_description := v_program_descriptions[v_program_index];
    v_source_program_id := 'sample-program-' || v_program_index;

    INSERT INTO public.programs (
      name, description, weeks, duration_weeks, workouts_per_week,
      is_active, created_by, slug
    ) VALUES (
      v_program_name, v_program_description, 1, 1, 5,
      false, v_admin_id::text, 'demo-' || v_source_program_id
    ) RETURNING id INTO v_program_id;

    INSERT INTO public.program_weeks (
      program_id, week_number, week_index, name, order_index
    ) VALUES (
      v_program_id, 1, 1, 'Week 1', 0
    ) RETURNING id INTO v_week_id;

    FOR v_day_index IN 1..5 LOOP
      v_definition_index := ((v_program_index - 1) * 5) + v_day_index;

      INSERT INTO public.program_workouts (
        program_id, program_week_id, week_id, name, title,
        day_index, day_of_week, order_in_week, duration_minutes
      ) VALUES (
        v_program_id, v_week_id, v_week_id,
        v_workout_titles[v_definition_index],
        v_workout_titles[v_definition_index],
        v_day_index, v_day_index, v_day_index, 40
      ) RETURNING id INTO v_workout_id;

      v_blocks := jsonb_build_array(
        jsonb_build_object(
          'type', 'warmup',
          'name', (ARRAY['Dynamic Warm-Up', 'Mobility Prep', 'Core Activation', 'Movement Prep', 'Cardio Warm-Up'])[v_day_index],
          'description', 'Move steadily through each exercise for two easy rounds.',
          'items', CASE v_day_index
            WHEN 1 THEN jsonb_build_array('Jumping Jack', 'Arm Circle')
            WHEN 2 THEN jsonb_build_array('March in Place', 'Bodyweight Good Morning')
            WHEN 3 THEN jsonb_build_array('High Knee March', 'Bird Dog')
            WHEN 4 THEN jsonb_build_array('Side Step', 'Shoulder Tap')
            ELSE jsonb_build_array('Jumping Jack', 'Inchworm')
          END
        ),
        jsonb_build_object(
          'type', 'linked_set',
          'name', v_primary_one[v_definition_index] || ' × ' || v_primary_two[v_definition_index] || ' Superset',
          'description', 'Alternate the two exercises for three rounds. Rest 60 seconds after each round.',
          'items', jsonb_build_array(v_primary_one[v_definition_index], v_primary_two[v_definition_index])
        ),
        jsonb_build_object(
          'type', CASE WHEN v_day_index = 5 THEN 'circuit' ELSE 'linked_set' END,
          'name', v_secondary_one[v_definition_index] || ' + ' || v_secondary_two[v_definition_index]
            || CASE WHEN v_day_index = 5 THEN ' Circuit' ELSE ' Superset' END,
          'description', CASE WHEN v_day_index = 5
            THEN 'Complete three steady rounds with controlled transitions.'
            ELSE 'Alternate the two exercises for three rounds. Rest 60 seconds after each round.'
          END,
          'items', jsonb_build_array(v_secondary_one[v_definition_index], v_secondary_two[v_definition_index])
        ),
        jsonb_build_object(
          'type', 'cooldown',
          'name', (ARRAY['Recovery Cooldown', 'Lower-Body Reset', 'Upper-Body Reset', 'Breathing Cooldown', 'Full-Body Stretch'])[v_day_index],
          'description', 'Slow down, breathe normally, and move through each position without forcing range.',
          'items', CASE v_day_index
            WHEN 1 THEN jsonb_build_array('Child''s Pose', 'Deep Breathing')
            WHEN 2 THEN jsonb_build_array('Standing Quad Stretch', 'Calf Stretch')
            WHEN 3 THEN jsonb_build_array('Chest Stretch', 'Triceps Stretch')
            WHEN 4 THEN jsonb_build_array('Cat-Cow', 'Deep Breathing')
            ELSE jsonb_build_array('Hamstring Stretch', 'Hip Flexor Stretch')
          END
        )
      );

      v_block_order := 0;
      FOR v_block IN
        SELECT value
        FROM jsonb_array_elements(v_blocks) WITH ORDINALITY AS t(value, ord)
        ORDER BY ord
      LOOP
        v_block_order := v_block_order + 1;

        SELECT bt.id
        INTO v_block_type_id
        FROM public.block_types bt
        WHERE bt.name = v_block->>'type';

        IF v_block_type_id IS NULL THEN
          RAISE EXCEPTION 'Missing block type: %', v_block->>'type';
        END IF;

        INSERT INTO public.movement_blocks (
          name, description, block_type_id, order_index, required_equipment
        ) VALUES (
          v_block->>'name', v_block->>'description', v_block_type_id,
          v_block_order, '[]'::jsonb
        ) RETURNING id INTO v_block_id;

        INSERT INTO public.program_workout_blocks (
          program_workout_id, movement_block_id, block_order, sequence
        ) VALUES (
          v_workout_id, v_block_id, v_block_order, v_block_order
        );

        v_item_order := 0;
        FOR v_item IN
          SELECT value
          FROM jsonb_array_elements(v_block->'items') WITH ORDINALITY AS t(value, ord)
          ORDER BY ord
        LOOP
          v_item_order := v_item_order + 1;
          v_item_name := trim(both '"' from v_item::text);

          SELECT m.id
          INTO v_movement_id
          FROM public.movements m
          WHERE lower(trim(m.name)) = lower(v_item_name)
          ORDER BY m.id
          LIMIT 1;

          IF v_movement_id IS NULL THEN
            INSERT INTO public.movements (
              name, description, is_assessment, required_equipment
            ) VALUES (
              v_item_name,
              'Generic demo movement used by the sample program builder data.',
              false,
              '[]'::jsonb
            ) RETURNING id INTO v_movement_id;
          END IF;

          v_is_duration := v_item_name IN (
            'Plank', 'Side Plank', 'Wall Sit', 'Deep Breathing',
            'March in Place', 'High Knees', 'Lateral Shuffle',
            'Child''s Pose', 'Standing Quad Stretch', 'Calf Stretch',
            'Chest Stretch', 'Triceps Stretch', 'Hamstring Stretch',
            'Hip Flexor Stretch', 'Cat-Cow'
          );
          v_sets := CASE WHEN v_block->>'type' IN ('warmup', 'cooldown') THEN 1 ELSE 3 END;
          v_target := CASE
            WHEN v_is_duration THEN 30
            WHEN v_block->>'type' IN ('warmup', 'cooldown') THEN 8
            ELSE 8 + ((v_definition_index + v_item_order) % 3) * 2
          END;
          v_rest := CASE WHEN v_block->>'type' IN ('linked_set', 'circuit') THEN 60 ELSE 0 END;

          INSERT INTO public.movement_block_items (
            movement_block_id, movement_id, sets, reps, duration_seconds,
            rest_seconds, order_index, default_dose
          ) VALUES (
            v_block_id,
            v_movement_id,
            v_sets,
            CASE WHEN v_is_duration THEN NULL ELSE v_target END,
            CASE WHEN v_is_duration THEN v_target ELSE NULL END,
            v_rest,
            v_item_order,
            jsonb_build_object(
              'sets', v_sets,
              'target', CASE WHEN v_is_duration
                THEN jsonb_build_object('kind', 'duration', 'value', v_target, 'unit', 'seconds')
                ELSE jsonb_build_object('kind', 'reps', 'value', v_target, 'unit', NULL)
              END,
              'rest', jsonb_build_object('scope', 'between_sets', 'seconds', v_rest),
              'parse_status', 'parsed'
            )
          );
        END LOOP;
      END LOOP;
    END LOOP;

    v_canonical := jsonb_build_object(
      'format_version', 1,
      'source', jsonb_build_object(
        'system', 'demo',
        'program_id', v_source_program_id,
        'program_name', v_program_name
      ),
      'program', jsonb_build_object(
        'name', v_program_name,
        'description', v_program_description,
        'days', '[]'::jsonb
      ),
      'issues', '[]'::jsonb,
      'manifest', jsonb_build_object(
        'canonical_workout_count', 5,
        'canonical_prescription_count', 20
      )
    );

    INSERT INTO public.program_imports (
      program_id, organization_id, source_system, source_program_id,
      format_version, canonical_payload, content_hash, imported_by
    ) VALUES (
      v_program_id, v_org_id, 'demo', v_source_program_id,
      1, v_canonical, md5(v_canonical::text), v_admin_id
    );
  END LOOP;
END;
$demo$;

COMMIT;

-- Compact verification summary for the terminal handoff.
SELECT
  (SELECT count(*) FROM public.program_imports pi
   JOIN public.organizations o ON o.id = pi.organization_id
   WHERE o.name = 'Test Org') AS demo_programs,
  (SELECT count(*) FROM public.program_workouts pw
   JOIN public.program_imports pi ON pi.program_id = pw.program_id
   JOIN public.organizations o ON o.id = pi.organization_id
   WHERE o.name = 'Test Org') AS demo_workouts,
  (SELECT count(*) FROM public.movement_blocks) AS demo_blocks,
  (SELECT count(*) FROM public.movements WHERE COALESCE(is_assessment, false) = false) AS demo_movements,
  (SELECT count(*) FROM public.profiles p
   JOIN public.organizations o ON o.id = p.organization_id
   WHERE o.name = 'Test Org'
     AND p.account_type = 'organization'
     AND p.organization_role = 'user') AS demo_athletes;
