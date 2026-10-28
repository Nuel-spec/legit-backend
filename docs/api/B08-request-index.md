# B08 Postman request index

Every route is copy-ready. Setup is repeated B02/B05/B06/B07 functionality; New is B08. Full bodies, headers and assertions are in the maintained collection.

1. **Setup: login seller**

   `POST {{baseUrl}}/api/v1/auth/login`

2. **Setup: login other**

   `POST {{baseUrl}}/api/v1/auth/login`

3. **Setup: login admin**

   `POST {{baseUrl}}/api/v1/auth/login`

4. **Setup: b08 guest basket**

   `POST {{baseUrl}}/api/v1/baskets`

5. **Setup: b08 item**

   `POST {{baseUrl}}/api/v1/baskets/items`

6. **Setup: b08 quote**

   `POST {{baseUrl}}/api/v1/checkout/quotes`

7. **Setup: b08 order**

   `POST {{baseUrl}}/api/v1/orders`

8. **Setup: b08 payment initialize**

   `POST {{baseUrl}}/api/v1/payments/initialize`

9. **Setup: b08 payment verify**

   `POST {{baseUrl}}/api/v1/payments/verify`

10. **New: guest progress**

   `GET {{baseUrl}}/api/v1/orders/{{b08OrderId}}/fulfilment`

11. **New: other owner denied**

   `GET {{baseUrl}}/api/v1/orders/{{b08OrderId}}/fulfilment`

12. **New: seller list own portions**

   `GET {{baseUrl}}/api/v1/seller/orders`

13. **New: cross seller status denied**

   `PATCH {{baseUrl}}/api/v1/seller/orders/{{b08SuborderId}}/status`

14. **New: delivery jump denied**

   `PATCH {{baseUrl}}/api/v1/admin/fulfilment/{{b08SuborderId}}/status`

15. **New: premature return denied**

   `POST {{baseUrl}}/api/v1/orders/{{b08OrderId}}/returns`

16. **New: seller processing**

   `PATCH {{baseUrl}}/api/v1/seller/orders/{{b08SuborderId}}/status`

17. **New: seller shipment denied**

   `PATCH {{baseUrl}}/api/v1/seller/orders/{{b08SuborderId}}/status`

18. **New: admin shipment**

   `PATCH {{baseUrl}}/api/v1/admin/fulfilment/{{b08SuborderId}}/status`

19. **New: shipped cancellation denied**

   `POST {{baseUrl}}/api/v1/orders/{{b08OrderId}}/returns`

20. **New: admin delivery**

   `PATCH {{baseUrl}}/api/v1/admin/fulfilment/{{b08SuborderId}}/status`

21. **New: partial return request**

   `POST {{baseUrl}}/api/v1/orders/{{b08OrderId}}/returns`

22. **New: identical return replay**

   `POST {{baseUrl}}/api/v1/orders/{{b08OrderId}}/returns`

23. **New: excessive return denied**

   `POST {{baseUrl}}/api/v1/orders/{{b08OrderId}}/returns`

24. **New: other customer return denied**

   `POST {{baseUrl}}/api/v1/orders/{{b08OrderId}}/returns`

25. **New: customer approval denied**

   `PATCH {{baseUrl}}/api/v1/admin/returns/{{b08ReturnId}}/review`

26. **New: admin approves partial return**

   `PATCH {{baseUrl}}/api/v1/admin/returns/{{b08ReturnId}}/review`

27. **New: no refund before inspection**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b08ReturnId}}/reconcile`

28. **New: damaged inspection no restock**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b08ReturnId}}/inspection`

29. **New: repeated inspection denied**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b08ReturnId}}/inspection`

30. **New: reconcile partial refund**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b08ReturnId}}/reconcile`

31. **New: repeat refund reconciliation**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b08ReturnId}}/reconcile`

32. **New: remaining quantity return**

   `POST {{baseUrl}}/api/v1/orders/{{b08OrderId}}/returns`

33. **New: approve remaining return**

   `PATCH {{baseUrl}}/api/v1/admin/returns/{{b08ReturnTwoId}}/review`

34. **New: resellable inspection**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b08ReturnTwoId}}/inspection`

35. **New: remaining refund**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b08ReturnTwoId}}/reconcile`

36. **New: owner outcomes and audit**

   `GET {{baseUrl}}/api/v1/orders/{{b08OrderId}}/fulfilment`

37. **New: admin return list**

   `GET {{baseUrl}}/api/v1/admin/returns`

38. **New: unauthenticated progress denied**

   `GET {{baseUrl}}/api/v1/orders/{{b08OrderId}}/fulfilment`

39. **New: basket token progress denied**

   `GET {{baseUrl}}/api/v1/orders/{{b08OrderId}}/fulfilment`

40. **New: finance recovery exceeds seller net denied**

   `POST {{baseUrl}}/api/v1/admin/refunds/{{b08RefundId}}/recovery`

41. **New: finance recovery recorded**

   `POST {{baseUrl}}/api/v1/admin/refunds/{{b08RefundId}}/recovery`

42. **New: finance recovery replay**

   `POST {{baseUrl}}/api/v1/admin/refunds/{{b08RefundId}}/recovery`

43. **New: finance recovery list**

   `GET {{baseUrl}}/api/v1/admin/refunds/recoveries`

44. **New: customer recovery list denied**

   `GET {{baseUrl}}/api/v1/admin/refunds/recoveries`

45. **Setup: b08Cancel guest basket**

   `POST {{baseUrl}}/api/v1/baskets`

46. **Setup: b08Cancel item**

   `POST {{baseUrl}}/api/v1/baskets/items`

47. **Setup: b08Cancel quote**

   `POST {{baseUrl}}/api/v1/checkout/quotes`

48. **Setup: b08Cancel order**

   `POST {{baseUrl}}/api/v1/orders`

49. **Setup: b08Cancel payment initialize**

   `POST {{baseUrl}}/api/v1/payments/initialize`

50. **Setup: b08Cancel payment verify**

   `POST {{baseUrl}}/api/v1/payments/verify`

51. **New: paid cancellation requested**

   `POST {{baseUrl}}/api/v1/orders/{{b08CancelOrderId}}/returns`

52. **New: approve cancellation**

   `PATCH {{baseUrl}}/api/v1/admin/returns/{{b08CancelReturnId}}/review`

53. **New: cancellation refund**

   `POST {{baseUrl}}/api/v1/admin/returns/{{b08CancelReturnId}}/reconcile`

54. **New: cancelled portion cannot ship**

   `PATCH {{baseUrl}}/api/v1/admin/fulfilment/{{b08CancelSuborderId}}/status`

55. **New: cancelled owner progress**

   `GET {{baseUrl}}/api/v1/orders/{{b08CancelOrderId}}/fulfilment`
