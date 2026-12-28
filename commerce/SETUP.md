# 비터북스 공식몰 운영 설정

두 도서 정가 각각 19,800원, 판매가 각각 17,820원, 일반 지역 무료배송, 제주·도서산간 추가 배송비. 2026-12-27 YES24 도서별 판매가 대조 및 대표 확인. 기존 NICEPAY 비터북스 SIR 가맹점 사용. 비터케어 결제 프로젝트·주문 DB·가맹점 키와 분리한다.

1. GitHub Pages 홈페이지를 그대로 두고 동일 저장소의 Cloudflare Pages 프로젝트에 `shop.bitterbooks.com`을 연결한다. 빌드 명령 없음, 출력 경로 `.`. `_worker.js`가 API를 처리한다. 기존 도메인/DNS 레코드는 변경하지 않는다.
2. 별도 D1 `bitterbooks-orders-db`를 만들고 `commerce/schema.sql` 적용 후 `SHOP_DB` 이름으로 바인딩한다.
3. `SHOP_ORIGIN`, `ADMIN_ORIGIN`은 `https://shop.bitterbooks.com`. `NICEPAY_MID`는 기존 비터북스 MID, `NICEPAY_MERCHANT_KEY`는 해당 MID의 유효한 운영 키를 Secret으로 직접 등록한다. 다른 가맹점 키를 재사용하지 않는다. 기존 MID에 새 결제 주소와 카드·간편결제 방식이 승인되었는지 NICEPAY에 확인한다.
4. Cloudflare Access 애플리케이션을 `/shop-admin*`, `/shop-test*`, `/api/admin/*`에 적용한다. 이메일 OTP로 승인된 담당자만 허용. `ACCESS_ISSUER`, `ACCESS_AUD`, `ADMIN_EMAIL`을 등록한다. 서버도 JWT 서명·발급자·대상·이메일·유효기간을 자체 검증한다. 인증되지 않은 관리자 API는 거부한다.
5. `SHOP_POLICY`에 실제 판매자 정보, 일반 지역 무료배송, 제주·도서산간 추가 배송비 및 발송 기간, 교환·반품·환불 절차와 비용, 개인정보 수집 목적/항목·보유·파기·위탁 및 고객센터를 검토하여 등록한다. `SHOP_POLICY_REVIEWED=true`는 확인 후 설정한다. 전자상거래 운영 및 가맹점 요건 확인 전 고객에게 오픈하지 않는다.
6. Cloudflare Email Sending의 비공개 `bitterbooks-order-mail` Worker와 `ORDER_MAIL_SERVICE` 서비스 바인딩을 설정한다. 공개 및 미리보기 URL은 비활성화하고 발신·수신 주소를 비터북스 전용으로 제한한다. 계정 전체 API 토큰을 만들지 않는다. 비터케어 알림 설정을 수정하지 않는다. 주문 알림에는 주문번호/상품/수량/금액만 포함하며 고객 배송정보는 보호된 주문 관리 화면에서 확인한다.
7. 기본값 `SHOP_ENABLED=false`, `SHOP_TEST_ENABLED=false`, `SHOP_LIVE_VERIFIED=false`, `SHOP_PG_APPROVED=false`. NICEPAY 확인 후 `SHOP_PG_APPROVED=true`, `SHOP_TEST_ENABLED=true`로 관리자만 `/shop-test`에서 17,820원 승인·취소 검증. 실제 테스트 결제는 담당자가 직접 진행한다. 배송 없음. PC/모바일 카드 및 가맹점에 활성화된 간편결제 확인, 승인/취소 및 관리자 주문 상태/알림 확인. 결제처에서 제공되지 않는 간편결제 브랜드는 보장하지 않는다.
8. 실제 승인·취소·알림 및 정책 검증 후 `SHOP_TEST_ENABLED=false`, `SHOP_LIVE_VERIFIED=true`, `SHOP_POLICY_REVIEWED=true`, `SHOP_ENABLED=true`. 대표가 실제 승인 시험 전에도 운영 개시를 명시적으로 승인한 경우 `SHOP_LAUNCH_AUTHORIZED=true`, `SHOP_TEST_ENABLED=false`, `SHOP_ENABLED=true`로 오픈 가능하되 `SHOP_LIVE_VERIFIED=false`는 유지한다. 첫 실제 승인 전 관리자에 첫 승인 대기를 표시하며, 가맹점/정책/배송비/주문 DB/메일 구성 검증과 승인 응답 검증은 동일하게 적용한다. 테스트 DB/키/데이터는 운영과 분리한다.
9. 발송 전 NICEPAY 관리자와 주문 상태 및 재고 대조, 주문 관리 화면에서 배송 준비 및 운송장 기록. 환불은 NICEPAY 관리자에서 수행하고 취소 조회 후 사이트 주문 상태를 반영한다. `review`/`approving` 상태는 재승인하지 않고 관리자 대사. 미결제 정보 삭제와 법정 주문기록 보존은 확정된 개인정보 정책에 맞추어 운영한다.

배송 추가금 설정: `SHOP_JEJU_FEE`, `SHOP_REMOTE_FEE` 원 단위 양의 정수. 기존 D1에는 `ALTER TABLE book_orders ADD COLUMN shipping_surcharge INTEGER NOT NULL DEFAULT 0 CHECK(shipping_surcharge BETWEEN 0 AND 20000);`를 한 번만 실행한다. 배송 지역과 우편번호·주소를 확인하고 추가금을 주문에 저장한다.

스티커는 오픈 기념 1+1으로 판매하며 기존 판매가 확인 후 `STICKER_PRICE`(원 단위 정수), `STICKER_PRICE_CONFIRMED=true`를 설정한다. 1세트 결제 시 2개를 발송한다. 가격 미확정 시 주문 불가.

로컬 검증: `node --test tests/books-shop.test.mjs` (임시 메모리 DB 및 모의 PG 응답, 실제 결제 없음).

## 검색 및 AI 커머스 (2026-12-28)

- 검색용 상품 상세 페이지: `https://shop.bitterbooks.com/products` 및 `/products/my-fingers-kongs-toes`, `/products/mr-inom`, `/products/inom-stop-sticker`. Worker가 결제 설정과 같은 `publicShopConfig`를 읽어 가격과 주문 가능 여부를 렌더링한다. 실제 수량별 재고 관리 기능은 없으며 주문 활성 상태를 온라인 주문 가능으로 표시한다. 품절 시 주문을 중지하도록 운영자가 결제 설정을 변경해야 한다.
- 상품 JSON-LD, 정가/판매가, ISBN, 사은품, 지역별 배송비, 정책과 상품별 직접 주문 링크 제공. 주문 폼의 `book`/`qty`는 제한된 상품 및 1~5 수량에만 적용된다. NICEPAY 결제와 동의 절차는 그대로 유지한다.
- 읽기 전용 `/api/shop/catalog`, `/api/shop/quote?sku=book1&qty=2&region=jeju`는 공개 상품 가격과 지역별 합계만 반환한다. 주문 생성/승인이나 개인정보 처리 기능이 아니다.
- Google Search Console: 쇼핑몰 사이트 소유권 확인 후 `https://shop.bitterbooks.com/sitemap.xml` 제출. Google Merchant Center: 웹사이트 소유권 확인 후 KR/KRW, 한국어, 무료 등록정보를 설정하고 `https://shop.bitterbooks.com/feeds/google.xml`을 예약 가져오기로 등록한다. 광고 캠페인은 설정하지 않는다. 피드는 해외/도서산간 배송비 오표시 방지를 위해 국내 최대 지역 추가비를 제출하며, 판매자 센터에서 한국 지역별 정확한 배송 설정이 가능한 경우 그 설정으로 대체하도록 조정한다. 스티커의 공식 GTIN/MPN이 있는 경우 실제 값만 등록한다. 이미지와 판매 조건 진단 결과에 따라 승인 여부를 확인한다.
- OpenAI Business Hub: 신원/사업자 확인 후 한국(KR)/원화(KRW) 피드 지원 여부를 확인한다. `https://shop.bitterbooks.com/feeds/openai.jsonl`은 KR용 준비 데이터이며 현재 지원되는 국가 목록과 실제 승인 여부는 별도 확인이 필요하다. 검색용 카탈로그 등록과 결제 연동은 별개다. 광고 및 ChatGPT 내 직접 결제는 비활성 상태이며 브라우저를 통한 자사몰 구매를 사용한다. 공식적인 결제 연동 승인과 PG 지원 없이는 직접 결제 자격을 활성화하지 않는다.
- 검색엔진은 공개 상품 정보만 크롤링하도록 한다. 관리자 인증, 주소 조회, 배송비/결제금액 검증, 주문 승인/서명 및 요청 제한은 유지한다. 크롤러 허용 설정은 인증이나 요청 제한을 우회하지 않으며, Cloudflare에서 검색용 봇 접근이 실제 허용인지 별도 점검한다.
- 검증: `node --test tests/*.test.mjs`.

## 여러 상품 묶음 주문 (2026-12-28)

- 상품마다 0~5개를 선택하여 한 주문번호와 한 번의 결제로 구매한다. 추가 배송비는 주문 전체에 한 번만 적용한다. 도서당 키링 1개, 스티커는 세트당 2개 발송한다.
- 기존 D1 주문을 변경하지 않는다. 처음 묶음 주문 생성 시 `book_order_items`를 안전하게 추가하고, 주문 헤더와 모든 상품 행을 D1 트랜잭션으로 저장한다. 기존 단일 주문은 원래 형식 그대로 읽는다. 묶음 주문의 헤더 `sku`, `qty`, `unit_price`는 호환용 첫 상품이며 발송·영수증·관리 화면은 `book_order_items`의 모든 행을 사용해야 한다. 결제 승인 전 상품 행 합계와 주문 금액을 대조한다.
- AI 비교 API 예: `/api/shop/quote?book1=2&book2=1&sticker=2&region=jeju`. 응답은 각 상품별 수량/가격/배송 개수/키링 수량과 배송비를 포함하며, `checkoutUrl`에서 같은 상품을 선택한다. 기존 단일 상품 쿼리도 유지한다.
