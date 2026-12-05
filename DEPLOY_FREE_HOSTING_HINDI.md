# Smart Earning — Free Hosting Setup (Render demo)

यह पैकेज Render के free web-service tier पर **demo/test deployment** के लिए तैयार किया गया है।

## जरूरी बात
- Render का free web service 15 मिनट बिना ट्रैफिक के बाद sleep हो सकता है; अगली बार खुलने में लगभग एक मिनट लग सकता है।
- Free web service का filesystem temporary है। Restart, redeploy या sleep पर SQLite database मिट सकता है। इसलिए इस free setup में असली users, महत्वपूर्ण account data या rewards जमा न करें।
- इसे public production app न मानें। स्थायी user data के लिए persistent database (जैसे managed PostgreSQL) और backend migration/security work जरूरी है।
- यह deploy package APK नहीं बनाता। APK में URL जोड़ने का काम deployment सफल होने के बाद होगा।

## आपके करने वाले कदम
1. GitHub पर अपना account बनाएं/लॉगिन करें।
2. इस ZIP को कंप्यूटर पर extract करें। मोबाइल से करना कठिन हो सकता है; जरूरत पड़े तो कंप्यूटर इस्तेमाल करें।
3. `smart_earning_connected` folder को GitHub repository में upload करें। `render.yaml` इसी folder के root में है।
4. https://render.com पर GitHub से sign up/log in करें।
5. Render Dashboard में **New → Blueprint** चुनें और अपनी GitHub repository connect करें।
6. Render `render.yaml` पढ़कर `smart-earning-demo` web service बनाएगा। Plan में Free चुनें और deploy करें।
7. Deploy पूरा होने पर Render आपको `https://...onrender.com` URL देगा। उसे सुरक्षित रखें।

## सुरक्षा
- ZIP या GitHub में `.env`, passwords, OTP, JWT secret या admin setup key न डालें। Render Blueprint secrets खुद generate करता है।
- Admin bootstrap endpoint को सार्वजनिक उपयोग से पहले disable/remove करना जरूरी है।
- वर्तमान game reward endpoint client के claims पर भरोसा करता है; इसे public launch से पहले server-side validation से ठीक करना जरूरी है।
- मोबाइल नंबर अभी OTP से verify नहीं होता।
- Points demo-only हैं; cash deposit, betting, withdrawal या cash prizes नहीं हैं।

## Official Render help
- https://render.com/docs/free
- https://render.com/docs/blueprint-spec
