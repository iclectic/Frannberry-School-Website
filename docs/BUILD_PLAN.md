# Frannberry Schools build plan

Frannberry is one trust with three schools: Nursery, Primary, and Secondary. This plan records the work in the order it is being built. Steps 1–16 are done.

## Done

### Step 1. Schools, headteachers, and class placement

- The trust has Nursery (ages 2–4, EYFS only), Primary (ages 4–11, EYFS, KS1, and KS2), and Secondary (ages 11–18, KS3, KS4, and KS5).
- Reception stays in Primary and is still EYFS.
- Each school has one headteacher with a `HEAD` account, separate from the office `ADMIN` account.
- A class belongs to one school and one key stage. A class that breaks the pairing is rejected.
- One parent can be linked to children in different schools. In the seed, David Smith has Poppy in Nursery, Isla in Primary, and Oliver in Secondary.
- Nursery children have a pupil record and cannot sign in. Primary and secondary pupils can.
- The public site names Nursery, Primary, and Secondary.
- `GET /api/v1/school/phases` is public. `GET /api/v1/school/me` returns the signed-in user’s schools, class, and children.

### Step 2. Who may open a conversation

- A parent may write only to a teacher of their own child, or the head of that child’s school.
- A teacher may write to another teacher in a school they both teach in, and to the head of a school they teach in.
- A pupil may write only to a teacher of their own class.
- A head may write to a teacher in their school or a parent of a pupil there.
- Office admin and other staff cannot open threads. Pupils cannot write to other pupils.
- A thread stores its purpose, school, and child. Opening the same pair again returns the existing thread.
- Unread counts include every message from someone else since the reader last opened the thread.
- `GET /api/v1/messaging/contacts` lists who the signed-in user may write to.
- `POST /api/v1/messaging/conversations` takes `participantId` and, when more than one child shares that person, `studentId`.

### Step 3. Parent weekly allowance

- A parent may send 5 messages a week to teachers, shared across every teacher thread, and 1 message a week to the head of each school a child attends.
- The week runs from Monday 00:00 Africa/Lagos (West Africa Time) to the next Monday 00:00. Nigeria does not change the clocks.
- The count and the insert happen in one database transaction. A send past the limit is refused and is not stored.
- Deleting a message does not restore the allowance. A teacher or head reply does not count.
- Teachers, pupils, and heads have no weekly limit.
- The composer shows the remaining count and closes when it reaches zero.
- `GET /api/v1/messaging/conversations/:id/allowance` returns the remaining allowance.

### Step 4. Account security

- Password reset uses its own table and no longer overwrites the authenticator secret.
- Refresh tokens and backup codes are stored as hashes. The authenticator secret is encrypted.
- MFA is marked on only after a valid code. Eight single-use backup codes are shown once.
- An account locks for 15 minutes after 5 failed sign-ins. A successful password reset clears the lock.
- `HEAD`, `ADMIN`, and `TEACHER` may sign in before MFA is confirmed, but that session can only open authenticator setup or sign out. Those roles cannot turn MFA off.
- Parents, pupils, and other staff may turn MFA on if they want to.

### Step 5. School-scoped dashboards

- A headteacher’s dashboard is their own school: its classes, teachers, and pupils. Pupils and classes from the other schools are not included.
- Nursery pupils are shown as unable to sign in. Primary and secondary pupils who have a login are shown as able to sign in.
- `GET /api/v1/school/dashboard` is only for a `HEAD` account.
- A parent can open a pupil record for their own child. A nursery child cannot sign in, so that record is how the parent sees the child’s school, class, and teacher.
- `GET /api/v1/school/children/:studentId` is only for a `PARENT` linked to that child. Another parent receives “Child not found”.

### Step 6. School-scoped teaching records

- Attendance, the timetable, and report cards for a pupil stay on that pupil’s own class, which must match their school and key stage. A record filed against another school or key stage is left out.
- A class announcement is visible for the same school and key stage. A sibling class in that key stage can see it. Another key stage, including Reception when the notice is for Year 3, cannot.
- A school announcement stays inside that school. A notice with no school is trust-wide and is listed separately.
- A parent sees one group for each child. A headteacher sees only their school. A teacher sees the classes they teach. The office admin still sees every school.

### Step 7. Admissions by school

- A family can apply to Nursery, Primary, or Secondary. The child’s age and key stage have to fit that school. A four-year-old belongs in Primary, and Reception stays EYFS.
- Offering a Nursery place creates a pupil record and no login.
- Offering a Primary or Secondary place can also create a login. The temporary password is shown once.
- A headteacher reviews only their own school. The office reviews every school, and that does not make the office account a headteacher.
- `POST /api/v1/admissions/applications` is public. `GET /api/v1/admissions/applications` and the enrol and decline routes are for `ADMIN` and `HEAD`.

### Step 8. Trust reports

- `GET /api/v1/reports/trust` is only for the office `ADMIN`. It lists Nursery, Primary, and Secondary in one report: pupils, who can sign in, classes and key stages, teachers, attendance, and applications.
- Nursery pupils are counted and shown as unable to sign in, including a nursery child who has a user id.
- A headteacher does not receive this report. `GET /api/v1/school/dashboard` stays limited to `HEAD`, so the office account is not a headteacher.

### Step 9. Release results, and nursery observations

- Saving or editing a score does not show it to a parent or pupil. `releasedAt` stays empty until a teacher who recorded it, or the headteacher of that pupil’s school, releases it. Editing a released score clears the release.
- Parents and pupils see only released progress. `GET /api/v1/results/family` returns one group per child. Nursery children are named from the pupil record.
- Nursery progress is an observation in an Early Years area, not a score. A score for a nursery pupil is rejected. An observation for Primary or Secondary is rejected.
- The office can read every school’s progress and cannot release it. Releasing stays with the teacher or that school’s headteacher.
- A report card includes only released scores.
- `POST /api/v1/results/:id/release` and `POST /api/v1/results/observations/:id/release` tell the parent, and the pupil when they can sign in.

### Step 10. Safeguarding notes and collection permission

- A safeguarding note is about one pupil. The family never sees it. A teacher sees only the notes they wrote for a class they teach. The headteacher of that school sees every note in the school. The office can read every school and does not write notes.
- A note is not edited or deleted. A correction is another note.
- A parent names the adults who may collect their own child. Another parent cannot. The child’s teacher and the headteacher of that school can read the list. The office can read every school. A pupil cannot change it.
- `GET /api/v1/safeguarding/notes` and `POST /api/v1/safeguarding/notes` hold the notes. `GET /api/v1/collection/permissions` and `POST /api/v1/collection/permissions` hold who may collect a child.

### Step 11. Tamper-evident audit and pupil export

- Each audit row stores the hash of the row before it. Changing a stored row breaks the chain. `GET /api/v1/admin/audit-logs/verify` is for the office admin and says whether the chain is intact.
- `GET /api/v1/reports/export/pupils` exports every pupil. A nursery child is included, named from the pupil record, and marked as unable to sign in. A user export does not include that child, because a nursery child has no login.

### Step 12. Find a pupil, and enter a score

- `GET /api/v1/search?q=` requires a signed-in user. A pupil is found from the pupil record, so a nursery child with no login can be found by name.
- The office finds every pupil. A headteacher finds their school. A teacher finds their classes. A parent finds their own children. A pupil finds only themselves. Other staff do not receive pupils.
- A nursery match is marked as unable to sign in. Announcements in the results stay inside the same school and key stage. Conversations are only the searcher’s own threads.
- A teacher can enter a score from the results page. Saving it does not release it. Nursery pupils are not offered a score.

### Step 13. School fees in naira

- A fee belongs to one school. Nursery, Primary, and Secondary each have their own term fee. A class fee, such as Year 7 science materials, stays inside that class.
- Amounts are naira. A class in another school cannot be attached to the fee.
- Generating invoices bills only pupils in that school, including a nursery child who cannot sign in.
- A parent sees one group for each child. A headteacher sees only their school. The office sees every school and is the only role that records a payment.
- A payment past the balance is refused.

### Step 14. Assignments stay in the class

- An assignment belongs to a Primary or Secondary class. Nursery work stays an observation, so a nursery class cannot take an assignment.
- A pupil submits only a published assignment for their own class. A parent sees each child’s published work, and a nursery child is named from the pupil record.
- A teacher sees the classes they teach. A headteacher sees their school. The office sees every school. Grading stays with the teacher who set the work.

### Step 15. Parent meetings

- A meeting belongs to one school. A teacher opens times in a school they teach.
- A parent books a time only for their own child, and only with a teacher of that child’s class. A nursery child is booked from the pupil record.
- A headteacher sees the meetings in their school. The office sees booked meetings across the trust.

### Step 16. Released progress

- A parent or pupil sees a score only after it is released. A draft stays with the school.
- The class average shown to a family uses released scores. A teacher, the head of that school, and the office can also see a draft, and the page says the family has not seen it yet.
- Nursery progress is the released observation, not a score chart. A nursery child is named from the pupil record.
- A parent sees their own children. A pupil sees only themselves. A teacher sees their classes. A headteacher sees their school. The office sees every school.
