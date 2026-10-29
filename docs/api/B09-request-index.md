# B09 Postman request index

Setup uses B02 authentication and B08 refund APIs. Populate fixture IDs first; all routes are copy-ready. Full headers/bodies/assertions are in the maintained collection.

1. **Setup: login seller**

   `POST {{baseUrl}}/api/v1/auth/login`

2. **Setup: login other**

   `POST {{baseUrl}}/api/v1/auth/login`

3. **Setup: login admin**

   `POST {{baseUrl}}/api/v1/auth/login`

4. **Setup: login finance**

   `POST {{baseUrl}}/api/v1/auth/login`

5. **New: held and available earnings**

   `GET {{baseUrl}}/api/v1/seller/earnings`

6. **New: other seller isolation**

   `GET {{baseUrl}}/api/v1/seller/earnings`

7. **New: unauthenticated earnings denied**

   `GET {{baseUrl}}/api/v1/seller/earnings`

8. **New: seller cannot request payouts**

   `POST {{baseUrl}}/api/v1/admin/payouts`

9. **New: finance cannot create administrator request**

   `POST {{baseUrl}}/api/v1/admin/payouts`

10. **New: submit encrypted synthetic bank**

   `POST {{baseUrl}}/api/v1/seller/bank`

11. **New: bank replay**

   `POST {{baseUrl}}/api/v1/seller/bank`

12. **New: changed bank key conflict**

   `POST {{baseUrl}}/api/v1/seller/bank`

13. **New: masked seller bank view**

   `GET {{baseUrl}}/api/v1/seller/bank`

14. **New: finance bank review list**

   `GET {{baseUrl}}/api/v1/finance/banks`

15. **New: administrator cannot approve bank**

   `PATCH {{baseUrl}}/api/v1/finance/banks/{{b09BankId}}`

16. **New: separate finance approves bank**

   `PATCH {{baseUrl}}/api/v1/finance/banks/{{b09BankId}}`

17. **New: read commission snapshot rule**

   `GET {{baseUrl}}/api/v1/admin/commission`

18. **New: finance cannot change commission**

   `PUT {{baseUrl}}/api/v1/admin/commission`

19. **New: version commission for future orders**

   `PUT {{baseUrl}}/api/v1/admin/commission`

20. **New: stale commission rejected**

   `PUT {{baseUrl}}/api/v1/admin/commission`

21. **New: held funds cannot pay**

   `POST {{baseUrl}}/api/v1/admin/payouts`

22. **New: payout below minimum denied**

   `POST {{baseUrl}}/api/v1/admin/payouts`

23. **New: administrator requests rejectable payout**

   `POST {{baseUrl}}/api/v1/admin/payouts`

24. **New: payout exact replay**

   `POST {{baseUrl}}/api/v1/admin/payouts`

25. **New: changed payout conflict**

   `POST {{baseUrl}}/api/v1/admin/payouts`

26. **New: administrator approval denied**

   `PATCH {{baseUrl}}/api/v1/finance/payouts/{{b09RejectedPayoutId}}`

27. **New: seller approval denied**

   `PATCH {{baseUrl}}/api/v1/finance/payouts/{{b09RejectedPayoutId}}`

28. **New: finance rejects unsubmitted request**

   `PATCH {{baseUrl}}/api/v1/finance/payouts/{{b09RejectedPayoutId}}`

29. **New: rejected funds eligible again**

   `GET {{baseUrl}}/api/v1/seller/earnings`

30. **New: repeated rejection is stale**

   `PATCH {{baseUrl}}/api/v1/finance/payouts/{{b09RejectedPayoutId}}`

31. **New: request eligible full fixture payout**

   `POST {{baseUrl}}/api/v1/admin/payouts`

32. **New: requested money reserved**

   `GET {{baseUrl}}/api/v1/seller/earnings`

33. **New: other seller payout denied**

   `GET {{baseUrl}}/api/v1/seller/payouts/{{b09PayoutId}}`

34. **New: finance approves main payout**

   `PATCH {{baseUrl}}/api/v1/finance/payouts/{{b09PayoutId}}`

35. **New: reconcile original transfer**

   `POST {{baseUrl}}/api/v1/admin/payouts/{{b09PayoutId}}/reconcile`

36. **New: repeat transfer reconciliation**

   `POST {{baseUrl}}/api/v1/admin/payouts/{{b09PayoutId}}/reconcile`

37. **New: seller payout details**

   `GET {{baseUrl}}/api/v1/seller/payouts/{{b09PayoutId}}`

38. **New: administrator payout details**

   `GET {{baseUrl}}/api/v1/admin/payouts/{{b09PayoutId}}`

39. **New: seller own payout list**

   `GET {{baseUrl}}/api/v1/seller/payouts`

40. **New: administrator payout list**

   `GET {{baseUrl}}/api/v1/admin/payouts`

41. **Setup: B08 audited return on paid-out fixture**

   `POST {{baseUrl}}/api/v1/admin/returns/orders/{{b09EligibleOrderId}}`

42. **Setup: B08 return approval**

   `PATCH {{baseUrl}}/api/v1/admin/returns/{{b09ReturnId}}/review`

43. **Setup: B08 inspection**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b09ReturnId}}/inspection`

44. **Setup: B08 refund reconciliation**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b09ReturnId}}/reconcile`

45. **New: paid refund creates recovery not negative payout**

   `GET {{baseUrl}}/api/v1/seller/earnings`

46. **New: seller cannot approve recovery**

   `PATCH {{baseUrl}}/api/v1/finance/recoveries/{{b09RecoveryId}}`

47. **New: finance approves capped recovery**

   `PATCH {{baseUrl}}/api/v1/finance/recoveries/{{b09RecoveryId}}`

48. **New: recovery and held balance stay distinct**

   `GET {{baseUrl}}/api/v1/seller/earnings`

49. **New: settled payout cannot be rejected manually**

   `PATCH {{baseUrl}}/api/v1/finance/payouts/{{b09PayoutId}}`

50. **New: forged transfer webhook denied**

   `POST {{baseUrl}}/api/v1/payments/webhooks/paystack`

51. **New: signed transfer webhook schedules verification**

   `POST {{baseUrl}}/api/v1/payments/webhooks/paystack`

52. **New: duplicate signed transfer webhook**

   `POST {{baseUrl}}/api/v1/payments/webhooks/paystack`

53. **New: verify scheduled original transfer again**

   `POST {{baseUrl}}/api/v1/admin/payouts/{{b09PayoutId}}/reconcile`

54. **New: final source-linked statement**

   `GET {{baseUrl}}/api/v1/seller/earnings`
