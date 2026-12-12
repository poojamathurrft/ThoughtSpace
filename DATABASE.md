# Database
Source of truth: `apps/api/prisma/schema.prisma`; migrations in `apps/api/prisma/migrations`.
UUID PKs, `timestamptz`, FKs, money as integer paise, no hard deletes of history.

## Integrity enforced in DB (migration `init`)
- `PointTransaction` and `ReimbursementPayment` are append-only (UPDATE/DELETE trigger raises). Corrections = REVERSAL/ADJUSTMENT rows (`reversesId` unique).
- CHECKs: positive paise, minutes 1..1440, progress 0..100, leave end ≥ start, non-zero points.
- Unique: `TaskAssignment(taskId,userId)`, `Task(generatedFromId,generatedFor)`, `ProjectMember`, `JobRun(job,periodKey)`, `Notification(userId,dedupeKey)`.

## Deviations from the requested entity list
- `Subtasks` = `Task.parentId` self-relation (no separate table).
- Added `AuthToken` (invite/reset), `TaskCommentEdit`, `UserAchievement`, `ActivityCategory`, `KnowledgeCategory`, `JobRun`.
- `PointCategories` doubles as reason presets; `RewardMilestones` merged into `Reward(kind=ACHIEVEMENT)`.
- Point balance = SUM(amount); no stored balance to drift.

## ER diagram (core)
```mermaid
erDiagram
  Role ||--o{ User : has
  User ||--o| InternProfile : has
  BusinessEntity ||--o{ Project : groups
  User ||--o{ Project : owns
  Project ||--o{ ProjectMember : has
  Project ||--o{ Task : contains
  Task ||--o{ Task : subtasks
  Task ||--o{ TaskAssignment : "per assignee"
  TaskAssignment ||--o{ TimeEntry : logs
  Task ||--o{ TaskComment : discusses
  Task ||--o{ DeadlineExtensionRequest : requests
  Task }o--o| RecurrenceRule : template
  User ||--o{ PointTransaction : "ledger (append-only)"
  Reward ||--o{ RewardRedemption : redeemed
  Reward ||--o{ UserAchievement : unlocked
  GrowthDimension ||--o{ Skill : has
  Skill ||--o{ GrowthAssessmentScore : scored
  GrowthAssessment ||--o{ GrowthAssessmentScore : has
  User ||--o{ LearningGoal : sets
  User ||--o{ LearningActivity : does
  User ||--o{ Idea : submits
  Idea ||--o{ IdeaComment : discussed
  Idea ||--o{ IdeaContributor : credits
  User ||--o{ FeedbackEntry : receives
  FeedbackEntry ||--o{ FeedbackResponse : answered
  User ||--o{ PrivateAdminNote : "admin only"
  User ||--o{ ReimbursementRequest : files
  ReimbursementRequest ||--o{ ReimbursementPayment : paid
  User ||--o{ LeaveRequest : files
  User ||--o{ Notification : receives
  User ||--o{ AuditLog : acts
```
Backups: Railway Postgres backups if plan allows; plus scheduled `pg_dump` via GitHub Action to R2 (Phase 7).
