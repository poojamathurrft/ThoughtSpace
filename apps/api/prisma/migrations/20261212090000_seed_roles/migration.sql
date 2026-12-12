-- Reference data: roles. Safe to re-run.
INSERT INTO "Role" ("id","key","name","description") VALUES
  (gen_random_uuid(),'ADMIN','Administrator','Full access'),
  (gen_random_uuid(),'INTERN','Intern','Own work, growth and requests'),
  (gen_random_uuid(),'EMPLOYEE','Employee','Reserved for future use'),
  (gen_random_uuid(),'FREELANCER','Freelancer','Reserved for future use'),
  (gen_random_uuid(),'COLLABORATOR','Collaborator','Reserved for future use')
ON CONFLICT ("key") DO NOTHING;
