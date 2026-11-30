# E-Commerce Backend (NestJS + MongoDB/Mongoose Repository Architecture)

A complete, 100% free & open-source E-Commerce REST API built with **NestJS**, **MongoDB/Mongoose**, **JWT + OTP Authentication**, **Local Multer Image Uploads**, and the **Generic Repository Pattern** (`src/DB/models`, `src/DB/repositories`, `src/modules`).

## Folder Structure

```text
src/
├── common/
│   ├── decorators/
│   │   ├── current-user.decorator.ts
│   │   ├── public.decorator.ts
│   │   └── roles.decorator.ts
│   ├── enums/
│   │   └── index.ts
│   ├── filters/
│   │   └── all-exceptions.filter.ts
│   ├── guards/
│   │   ├── auth.guard.ts
│   │   └── roles.guard.ts
│   ├── utils/
│   │   ├── hash.util.ts
│   │   └── multer.util.ts
│   └── index.ts
├── DB/
│   ├── models/
│   │   ├── brand.model.ts
│   │   ├── cart.model.ts
│   │   ├── category.model.ts
│   │   ├── coupon.model.ts
│   │   ├── order.model.ts
│   │   ├── payment.model.ts
│   │   ├── product.model.ts
│   │   ├── review.model.ts
│   │   ├── subCategory.model.ts
│   │   └── user.model.ts
│   └── repositories/
│       ├── brand.repository.ts
│       ├── cart.repository.ts
│       ├── category.repository.ts
│       ├── coupon.repository.ts
│       ├── database.repository.ts
│       ├── order.repository.ts
│       ├── payment.repository.ts
│       ├── product.repository.ts
│       ├── review.repository.ts
│       ├── subCategory.repository.ts
│       └── user.repository.ts
├── modules/
│   ├── auth/
│   │   ├── dto/auth.dto.ts
│   │   ├── auth.controller.ts
│   │   ├── auth.module.ts
│   │   └── auth.service.ts
│   ├── brands/
│   │   ├── dto/createBrand.dto.ts
│   │   ├── brand.controller.ts
│   │   ├── brand.module.ts
│   │   └── brand.service.ts
│   ├── cart/
│   │   ├── dto/cart.dto.ts
│   │   ├── cart.controller.ts
│   │   ├── cart.module.ts
│   │   ├── cart.service.spec.ts
│   │   └── cart.service.ts
│   ├── category/
│   │   ├── dto/createCategory.dto.ts
│   │   ├── category.controller.ts
│   │   ├── category.module.ts
│   │   └── category.service.ts
│   ├── coupons/
│   │   ├── dto/createCoupon.dto.ts
│   │   ├── coupon.controller.ts
│   │   ├── coupon.module.ts
│   │   ├── coupon.service.spec.ts
│   │   └── coupon.service.ts
│   ├── dashboard/
│   │   ├── dashboard.controller.ts
│   │   ├── dashboard.module.ts
│   │   └── dashboard.service.ts
│   ├── orders/
│   │   ├── dto/createOrder.dto.ts
│   │   ├── order.controller.ts
│   │   ├── order.module.ts
│   │   └── order.service.ts
│   ├── payment/
│   │   ├── dto/payment.dto.ts
│   │   ├── payment.controller.ts
│   │   ├── payment.module.ts
│   │   ├── payment.service.spec.ts
│   │   └── payment.service.ts
│   ├── products/
│   │   ├── dto/createproduct.dto.ts
│   │   ├── product.controller.ts
│   │   ├── product.module.ts
│   │   └── product.service.ts
│   ├── reviews/
│   │   ├── dto/createReview.dto.ts
│   │   ├── review.controller.ts
│   │   ├── review.module.ts
│   │   └── review.service.ts
│   ├── subCategory/
│   │   ├── dto/createSubCategory.dto.ts
│   │   ├── subCategory.controller.ts
│   │   ├── subCategory.module.ts
│   │   └── subCategory.service.ts
│   └── users/
│       ├── dto/user.dto.ts
│       ├── user.controller.ts
│       ├── user.module.ts
│       └── user.service.ts
├── app.controller.spec.ts
├── app.controller.ts
├── app.module.ts
├── app.service.ts
└── main.ts
```

## API Endpoints Overview (Base URL: `/api/v1`)

| Module | Endpoints | Features |
| :--- | :--- | :--- |
| **Auth** | `POST /auth/signup`, `POST /auth/confirm-email`, `POST /auth/resend-otp`, `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password` | Registration, OTP verification & resend, JWT login, and password reset |
| **Users** | `GET /users/profile`, `PATCH /users/profile` (`avatar` upload), `PATCH /users/change-password`, `GET /users/addresses`, `POST /users/addresses`, `PATCH /users/addresses/:addressId/default`, `DELETE /users/addresses/:addressId`, `GET /users/wishlist`, `POST /users/wishlist/:productId`, `GET /users`, `PATCH /users/:id/role`, `PATCH /users/:id/restore`, `DELETE /users/:id` | Profile & avatar upload, shipping address book, wishlist, and admin user management |
| **Brands** | `POST /brands` (`image` upload), `GET /brands`, `GET /brands/:idOrSlug`, `PATCH /brands/:id`, `PATCH /brands/:id/freeze`, `PATCH /brands/:id/restore`, `DELETE /brands/:id` | Brand CRUD, auto-slugs, local Multer logo upload, freeze/restore |
| **Categories** | `POST /categories` (`image` upload), `GET /categories`, `GET /categories/:id/subcategories`, `GET /categories/:idOrSlug`, `PATCH /categories/:id`, `PATCH /categories/:id/freeze`, `PATCH /categories/:id/restore`, `DELETE /categories/:id` | Category CRUD, brand associations, subcategory lookup, freeze/restore |
| **SubCategories** | `POST /subcategories` (`image` upload), `GET /subcategories`, `GET /subcategories/:idOrSlug`, `PATCH /subcategories/:id`, `PATCH /subcategories/:id/freeze`, `PATCH /subcategories/:id/restore`, `DELETE /subcategories/:id` | SubCategory CRUD linked to parent category with freeze/restore |
| **Products** | `POST /products` (`mainImage` + `subImages` upload), `GET /products`, `GET /products/:idOrSlug`, `PATCH /products/:id`, `PATCH /products/:id/freeze`, `PATCH /products/:id/restore`, `DELETE /products/:id` | Product CRUD, discount -> `finalPrice`, variants (`colors`, `sizes`), category/subcategory/brand/price/stock/rating filters & sorting |
| **Reviews** | `POST /reviews`, `GET /reviews/product/:productId`, `PATCH /reviews/:id`, `DELETE /reviews/:id` | Customer reviews with automatic `avgRating` & `ratingsCount` calculation |
| **Cart** | `GET /cart`, `POST /cart`, `PATCH /cart/:productId`, `PATCH /cart/remove-items`, `DELETE /cart/:productId`, `DELETE /cart` | Persistent cart, add/increment with stock check, update quantity, single/batch item removal, clear cart |
| **Coupons** | `POST /coupons`, `POST /coupons/bulk`, `POST /coupons/apply`, `GET /coupons`, `GET /coupons/:code`, `PATCH /coupons/:id`, `DELETE /coupons/:id` | Strictly single-use coupons (permanently burned once redeemed), bulk generator, and cart discount preview |
| **Orders** | `POST /orders`, `POST /orders/cash`, `POST /orders/direct`, `POST /orders/:id/pay-wallet`, `POST /orders/:id/pay-card`, `GET /orders/my-orders`, `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/cancel`, `PATCH /orders/:id/return`, `PATCH /orders/:id/status` | Cart checkout, explicit cash order, Buy-Now direct order, single-use coupon burn, stock management, cancellations, and post-delivery returns |
| **Payment** | `GET /payment/wallet`, `POST /payment/wallet/topup`, `POST /payment/pay-wallet/:orderId`, `POST /payment/pay-card/:orderId`, `GET /payment/my-payments`, `GET /payment` | 100% free self-hosted Cash on Delivery, In-App Wallet, and Luhn-validated Card Simulator |
| **Dashboard** | `GET /dashboard/stats` | Admin store analytics: revenue, order status breakdown, catalog counts, top-selling products, and low-stock alerts |

## Getting Started

1. Configure `.env` (or copy `.env.example` to `.env`):
   ```env
   PORT=3000
   MONGO_URI=mongodb://127.0.0.1:27017/ecommerce_db
   JWT_SECRET=super-secret-jwt-key-change-in-production
   JWT_EXPIRES_IN=7d
   SALT_ROUNDS=10
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run in development mode:
   ```bash
   npm run start:dev
   ```
   Uploaded images are served automatically at `http://localhost:3000/uploads/...`.
4. Build and run tests:
   ```bash
   npm run build
   npm test
   ```
