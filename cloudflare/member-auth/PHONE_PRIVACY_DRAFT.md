# Phone authentication privacy amendment — draft, not effective

Before enabling phone authentication, update both privacy/index.html and en/privacy/index.html. Keep the current effective date until the actual notice and launch date are confirmed.

## Korean draft
휴대폰 인증을 선택하면 휴대폰 번호, Firebase 인증 식별자, 인증 결과 및 회원 계정 연결 정보가 회원가입·로그인과 부정 이용 방지 목적으로 처리됩니다. 인증번호 발송 및 확인은 Google Firebase Authentication을 이용하며, 휴대폰 번호와 인증에 필요한 정보가 Google에 전송됩니다. 연구소는 인증번호 원문을 회원 데이터베이스에 저장하지 않습니다. 휴대폰 인증을 선택하지 않는 이용자는 기존 이메일 또는 Google 계정 인증을 이용할 수 있습니다.

## English draft
If you choose phone authentication, your mobile number, Firebase authentication identifier, verification result and account-link information are processed for registration, sign-in and abuse prevention. Google Firebase Authentication handles SMS delivery and verification; your mobile number and information necessary for authentication are transmitted to Google. SSS Robotics does not store the original SMS verification code in its membership database. Email and Google account authentication remain alternatives.

## Release blockers
- Verify Google contractual terms, processing countries, recipient/contact details, transfer basis, retention and deletion procedures, and anti-abuse data use before publishing.
- Confirm deletion of both Firebase identity and D1 mapping on account deletion; document retention and recovery rules.
- Implement durable consent records with policy version and timestamp before launch.
- Confirm actual deployment date and required advance notice; do not represent this draft as legally reviewed or effective.
