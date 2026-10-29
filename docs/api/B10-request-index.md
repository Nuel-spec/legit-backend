# B10 manual request index

Run guarded seed:b10:local (retained development) or seed:b10 (disposable MySQL) first. Populate its three fixture IDs; run B10 in order. Bodies, capture scripts and assertions are in the maintained collection.

1. **Setup: login buyer**

   `POST {{baseUrl}}/api/v1/auth/login`

2. **Setup: login admin**

   `POST {{baseUrl}}/api/v1/auth/login`

3. **Setup: login finance**

   `POST {{baseUrl}}/api/v1/auth/login`

4. **Setup: login support**

   `POST {{baseUrl}}/api/v1/auth/login`

5. **Setup: login other**

   `POST {{baseUrl}}/api/v1/auth/login`

6. **New: public reviews initially empty**

   `GET {{baseUrl}}/api/v1/products/{{b10ProductId}}/reviews`

7. **New: guest review denied**

   `POST {{baseUrl}}/api/v1/reviews`

8. **New: nonpurchaser denied**

   `POST {{baseUrl}}/api/v1/reviews`

9. **New: eligible buyer submits review**

   `POST {{baseUrl}}/api/v1/reviews`

10. **New: duplicate review denied**

   `POST {{baseUrl}}/api/v1/reviews`

11. **New: pending review hidden**

   `GET {{baseUrl}}/api/v1/products/{{b10ProductId}}/reviews`

12. **New: finance cannot moderate**

   `PATCH {{baseUrl}}/api/v1/admin/reviews/{{b10ReviewId}}`

13. **New: support cannot moderate**

   `PATCH {{baseUrl}}/api/v1/admin/reviews/{{b10ReviewId}}`

14. **New: administrator queue**

   `GET {{baseUrl}}/api/v1/admin/reviews`

15. **New: approve negative rating**

   `PATCH {{baseUrl}}/api/v1/admin/reviews/{{b10ReviewId}}`

16. **New: approved review public**

   `GET {{baseUrl}}/api/v1/products/{{b10ProductId}}/reviews`

17. **New: other customer edit denied**

   `PATCH {{baseUrl}}/api/v1/reviews/{{b10ReviewId}}`

18. **New: buyer edits review**

   `PATCH {{baseUrl}}/api/v1/reviews/{{b10ReviewId}}`

19. **New: edited review hidden again**

   `GET {{baseUrl}}/api/v1/products/{{b10ProductId}}/reviews`

20. **New: stale moderation denied**

   `PATCH {{baseUrl}}/api/v1/admin/reviews/{{b10ReviewId}}`

21. **New: reject inappropriate content**

   `PATCH {{baseUrl}}/api/v1/admin/reviews/{{b10ReviewId}}`

22. **New: rejected review hidden**

   `GET {{baseUrl}}/api/v1/products/{{b10ProductId}}/reviews`

23. **New: invalid rating denied**

   `POST {{baseUrl}}/api/v1/reviews`

24. **New: finance cannot publish banner**

   `POST {{baseUrl}}/api/v1/admin/banners`

25. **New: administrator creates draft banner**

   `POST {{baseUrl}}/api/v1/admin/banners`

26. **New: draft banner hidden**

   `GET {{baseUrl}}/api/v1/banners`

27. **New: publish banner**

   `PUT {{baseUrl}}/api/v1/admin/banners/{{b10BannerId}}`

28. **New: published banner public**

   `GET {{baseUrl}}/api/v1/banners`

29. **New: stale banner change denied**

   `PUT {{baseUrl}}/api/v1/admin/banners/{{b10BannerId}}`

30. **New: archive banner**

   `PUT {{baseUrl}}/api/v1/admin/banners/{{b10BannerId}}`

31. **New: support reports denied**

   `GET {{baseUrl}}/api/v1/admin/reports/sales?from={{b10From}}&to={{b10To}}&provider=fake`

32. **New: buyer reports denied**

   `GET {{baseUrl}}/api/v1/admin/reports/sales?from={{b10From}}&to={{b10To}}&provider=fake`

33. **New: finance sales report**

   `GET {{baseUrl}}/api/v1/admin/reports/sales?from={{b10From}}&to={{b10To}}&provider=fake`

34. **New: finance refunds report**

   `GET {{baseUrl}}/api/v1/admin/reports/refunds?from={{b10From}}&to={{b10To}}&provider=fake`

35. **New: finance commissions report**

   `GET {{baseUrl}}/api/v1/admin/reports/commissions?from={{b10From}}&to={{b10To}}&provider=fake`

36. **New: finance earnings report**

   `GET {{baseUrl}}/api/v1/admin/reports/earnings?from={{b10From}}&to={{b10To}}&provider=fake`

37. **New: finance payouts report**

   `GET {{baseUrl}}/api/v1/admin/reports/payouts?from={{b10From}}&to={{b10To}}&provider=fake`

38. **New: finance recoveries report**

   `GET {{baseUrl}}/api/v1/admin/reports/recoveries?from={{b10From}}&to={{b10To}}&provider=fake`

39. **New: finance balances report**

   `GET {{baseUrl}}/api/v1/admin/reports/balances?from={{b10From}}&to={{b10To}}&provider=fake`

40. **New: safe sales CSV export**

   `GET {{baseUrl}}/api/v1/admin/reports/sales?from={{b10From}}&to={{b10To}}&provider=fake&format=csv`

41. **New: live source remains separate**

   `GET {{baseUrl}}/api/v1/admin/reports/sales?from={{b10From}}&to={{b10To}}&provider=paystack_live`

42. **New: invalid range denied**

   `GET {{baseUrl}}/api/v1/admin/reports/sales?from={{b10From}}&to={{b10From}}&provider=fake`

43. **New: existing paid popularity**

   `GET {{baseUrl}}/api/v1/products?sort=popularity`

44. **New: existing related products**

   `GET {{baseUrl}}/api/v1/products/{{b10ProductId}}/related`
