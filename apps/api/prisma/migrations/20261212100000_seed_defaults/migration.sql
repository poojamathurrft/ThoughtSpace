-- Editable defaults (Pooja can add/disable all of these in Settings).
INSERT INTO "TaskCategory" ("id","name","sortOrder") VALUES
 (gen_random_uuid(),'Cafe operations',1),(gen_random_uuid(),'Research',2),(gen_random_uuid(),'Marketing',3),
 (gen_random_uuid(),'Social media',4),(gen_random_uuid(),'Content writing',5),(gen_random_uuid(),'Design',6),
 (gen_random_uuid(),'Event management',7),(gen_random_uuid(),'Business development',8),
 (gen_random_uuid(),'Learning and development',9),(gen_random_uuid(),'Client-related work',10),(gen_random_uuid(),'Miscellaneous',11)
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "ExpenseCategory" ("id","name") VALUES
 (gen_random_uuid(),'Printing'),(gen_random_uuid(),'Cafe supplies'),(gen_random_uuid(),'Decor and materials'),(gen_random_uuid(),'Travel'),(gen_random_uuid(),'Other')
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "LeaveType" ("id","name") VALUES (gen_random_uuid(),'Personal'),(gen_random_uuid(),'Sick'),(gen_random_uuid(),'Exams'),(gen_random_uuid(),'Other')
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "PointCategory" ("id","name","sortOrder") VALUES
 (gen_random_uuid(),'Quality of work',1),(gen_random_uuid(),'Initiative',2),(gen_random_uuid(),'Smart thinking',3),
 (gen_random_uuid(),'Quick thinking',4),(gen_random_uuid(),'Exceptional work',5),(gen_random_uuid(),'Missed deadline',6),(gen_random_uuid(),'Inefficiency',7)
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "ActivityCategory" ("id","name") VALUES
 (gen_random_uuid(),'Cafe visit'),(gen_random_uuid(),'Observation'),(gen_random_uuid(),'Owner conversation'),(gen_random_uuid(),'Workshop'),
 (gen_random_uuid(),'Competitor research'),(gen_random_uuid(),'Skill learning'),(gen_random_uuid(),'Networking'),(gen_random_uuid(),'Event'),(gen_random_uuid(),'Experiment')
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "KnowledgeCategory" ("id","name") VALUES
 (gen_random_uuid(),'Research'),(gen_random_uuid(),'Guidelines'),(gen_random_uuid(),'Learning resources'),(gen_random_uuid(),'Business references')
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "AppSetting" ("key","value","updatedAt") VALUES
 ('growth.scaleMax','5',now()),('review.intervalDays','14',now()),('deadline.reminderDays','2',now())
ON CONFLICT ("key") DO NOTHING;
