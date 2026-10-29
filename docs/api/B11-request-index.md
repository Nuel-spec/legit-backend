# B11 Postman request index

Guarded seed:b11:local (retained development) or seed:b11 (disposable MySQL) supplies account IDs and a terminal synthetic emailJobId. Set b11CustomerId, b11SupportId, b11EmailJobId; run B11 in order. Actual Socket.IO cases run through npm run test:socket, not HTTP Postman.

1. **Setup: login customer**

   `POST {{baseUrl}}/api/v1/auth/login`

2. **Setup: login other**

   `POST {{baseUrl}}/api/v1/auth/login`

3. **Setup: login support**

   `POST {{baseUrl}}/api/v1/auth/login`

4. **Setup: login admin**

   `POST {{baseUrl}}/api/v1/auth/login`

5. **Setup: login finance**

   `POST {{baseUrl}}/api/v1/auth/login`

6. **Setup: login seller**

   `POST {{baseUrl}}/api/v1/auth/login`

7. **New: guest support denied**

   `POST {{baseUrl}}/api/v1/support/threads`

8. **New: finance support queue denied**

   `GET {{baseUrl}}/api/v1/support/threads`

9. **New: customer creates thread**

   `POST {{baseUrl}}/api/v1/support/threads`

10. **New: thread exact replay**

   `POST {{baseUrl}}/api/v1/support/threads`

11. **New: changed thread key conflict**

   `POST {{baseUrl}}/api/v1/support/threads`

12. **New: other customer thread denied**

   `GET {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}`

13. **New: customer own list**

   `GET {{baseUrl}}/api/v1/support/threads`

14. **New: support shared queue**

   `GET {{baseUrl}}/api/v1/support/threads`

15. **New: customer sends message**

   `POST {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}/messages`

16. **New: message exact retry**

   `POST {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}/messages`

17. **New: changed message retry conflict**

   `POST {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}/messages`

18. **New: support replies**

   `POST {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}/messages`

19. **New: owner HTTP history**

   `GET {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}/messages?after=0`

20. **New: reconnect offset history**

   `GET {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}/messages?after={{b11MessageId}}`

21. **New: other history denied**

   `GET {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}/messages?after=0`

22. **New: owner cannot close**

   `PATCH {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}`

23. **New: staff assigns and closes**

   `PATCH {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}`

24. **New: closed thread rejects new message**

   `POST {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}/messages`

25. **New: committed message replay survives close**

   `POST {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}/messages`

26. **New: owner reopens**

   `PATCH {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}`

27. **New: stale thread decision denied**

   `PATCH {{baseUrl}}/api/v1/support/threads/{{b11ThreadId}}`

28. **New: seller can list own support**

   `GET {{baseUrl}}/api/v1/support/threads`

29. **New: private notifications HTTP fallback**

   `GET {{baseUrl}}/api/v1/notifications?after=0`

30. **New: customer marketing preference**

   `GET {{baseUrl}}/api/v1/me/marketing`

31. **New: unknown consent terms rejected**

   `PUT {{baseUrl}}/api/v1/me/marketing`

32. **New: explicit marketing opt in**

   `PUT {{baseUrl}}/api/v1/me/marketing`

33. **New: finance cannot create campaigns**

   `POST {{baseUrl}}/api/v1/admin/marketing/campaigns`

34. **New: administrator creates campaign**

   `POST {{baseUrl}}/api/v1/admin/marketing/campaigns`

35. **New: campaign exact replay**

   `POST {{baseUrl}}/api/v1/admin/marketing/campaigns`

36. **New: campaign changed retry denied**

   `POST {{baseUrl}}/api/v1/admin/marketing/campaigns`

37. **New: support cannot dispatch marketing**

   `POST {{baseUrl}}/api/v1/admin/marketing/campaigns/{{b11CampaignId}}/dispatch`

38. **New: freeze and dispatch audience once**

   `POST {{baseUrl}}/api/v1/admin/marketing/campaigns/{{b11CampaignId}}/dispatch`

39. **New: dispatch exact retry**

   `POST {{baseUrl}}/api/v1/admin/marketing/campaigns/{{b11CampaignId}}/dispatch`

40. **New: campaign queue metadata**

   `GET {{baseUrl}}/api/v1/admin/marketing/campaigns/{{b11CampaignId}}`

41. **New: own unsubscribe capability**

   `POST {{baseUrl}}/api/v1/me/marketing/unsubscribe-token`

42. **New: public unsubscribe**

   `POST {{baseUrl}}/api/v1/marketing/unsubscribe`

43. **New: repeated unsubscribe safe**

   `POST {{baseUrl}}/api/v1/marketing/unsubscribe`

44. **New: opted out state**

   `GET {{baseUrl}}/api/v1/me/marketing`

45. **New: administrator suppresses recipient**

   `POST {{baseUrl}}/api/v1/admin/marketing/suppressions`

46. **New: suppressed preference version**

   `GET {{baseUrl}}/api/v1/me/marketing`

47. **New: opt in cannot clear admin suppression**

   `PUT {{baseUrl}}/api/v1/me/marketing`

48. **New: support cannot see email job metadata**

   `GET {{baseUrl}}/api/v1/admin/notifications/email-jobs/{{b11EmailJobId}}`

49. **New: administrator sees safe email metadata**

   `GET {{baseUrl}}/api/v1/admin/notifications/email-jobs/{{b11EmailJobId}}`

50. **New: support still cannot read financial reports**

   `GET {{baseUrl}}/api/v1/admin/reports/sales?from=2026-10-01T00:00:00Z&to=2026-11-01T00:00:00Z&provider=fake`
