import { Banknote, Bus, Info as InfoIcon, Languages, PhoneCall, ShieldCheck, Sun, Wifi } from 'lucide-react';
import { INFO_EXTRA, useI18n } from '../i18n.js';

const CONTENT = {
  uz: {
    emergency: 'Favqulodda raqamlar',
    nums: [['101', "Yong'in xizmati"], ['102', 'Politsiya'], ['103', 'Tez yordam'], ['104', 'Gaz xizmati']],
    blocks: [
      { icon: Banknote, h: "Pul va to'lov", items: ["Milliy valyuta — so'm (UZS).", 'Mahalliy kartalar: Uzcard va Humo. Visa/Mastercard yirik mehmonxona, restoran va savdo markazlarida ishlaydi.', 'Bozor va kichik do\'konlarda naqd pul olib yuring. Pulni bank yoki rasmiy ayirboshlash shoxobchalarida almashtiring.'] },
      { icon: Bus, h: 'Transport', items: ["Shaharlararo: “Afrosiyob” tezyurar poyezdi Toshkent — Samarqand — Buxoro yo'nalishida.", 'Shahar ichida: Yandex Go va boshqa taksi ilovalari; Toshkent metrosi arzon va qulay.', "Chiptalarni rasmiy temir yo'l saytida oldindan oling."] },
      { icon: ShieldCheck, h: 'Hujjatlar', items: ['Pasportni doim yoningizda olib yuring.', "Mehmonxonalar xorijiy mehmonlarni avtomatik ro'yxatga oladi.", 'Ba\'zi joylarda (masalan, teleminora) pasport so\'raladi.'] },
      { icon: Sun, h: 'Ob-havo va kiyim', items: ["Eng qulay mavsumlar — bahor (aprel–may) va kuz (sentyabr–oktyabr).", 'Yozda +40°C gacha issiq bo\'ladi: suv, bosh kiyim va quyoshdan himoya kremi oling.', 'Masjid va ziyoratgohlarga yopiq kiyimda kiring.'] },
      { icon: Wifi, h: 'Aloqa', items: ['SIM-kartani aeroport yoki operator ofisidan pasport bilan olish mumkin.', 'Ko\'pchilik kafe va mehmonxonalarda bepul Wi-Fi bor.'] },
      { icon: Languages, h: 'Foydali iboralar', items: ['Assalomu alaykum — Salom', 'Rahmat — Rahmat', 'Qancha turadi? — Narxi qancha?', 'Hisob, iltimos — Hisobni bering'] },
    ],
  },
  ru: {
    emergency: 'Экстренные номера',
    nums: [['101', 'Пожарная служба'], ['102', 'Полиция'], ['103', 'Скорая помощь'], ['104', 'Газовая служба']],
    blocks: [
      { icon: Banknote, h: 'Деньги и оплата', items: ['Национальная валюта — сум (UZS).', 'Местные карты: Uzcard и Humo. Visa/Mastercard принимают в крупных отелях, ресторанах и ТРЦ.', 'На базарах нужны наличные. Меняйте деньги в банках и официальных обменниках.'] },
      { icon: Bus, h: 'Транспорт', items: ['Между городами: скоростной поезд «Афросиёб» Ташкент — Самарканд — Бухара.', 'В городе: Yandex Go и другие такси; метро Ташкента недорогое и удобное.', 'Билеты на поезд покупайте заранее на официальном сайте ж/д.'] },
      { icon: ShieldCheck, h: 'Документы', items: ['Всегда имейте при себе паспорт.', 'Отели автоматически регистрируют иностранных гостей.', 'В некоторых местах (например, телебашня) нужен паспорт.'] },
      { icon: Sun, h: 'Погода и одежда', items: ['Лучшее время — весна (апрель–май) и осень (сентябрь–октябрь).', 'Летом до +40°C: вода, головной убор и солнцезащитный крем.', 'В мечети и святыни — в закрытой одежде.'] },
      { icon: Wifi, h: 'Связь', items: ['SIM-карту можно купить по паспорту в аэропорту или офисе оператора.', 'Во многих кафе и отелях есть бесплатный Wi-Fi.'] },
      { icon: Languages, h: 'Полезные фразы (узб.)', items: ['Assalomu alaykum — Здравствуйте', 'Rahmat — Спасибо', 'Qancha turadi? — Сколько стоит?', 'Hisob, iltimos — Счёт, пожалуйста'] },
    ],
  },
  en: {
    emergency: 'Emergency numbers',
    nums: [['101', 'Fire service'], ['102', 'Police'], ['103', 'Ambulance'], ['104', 'Gas emergency']],
    blocks: [
      { icon: Banknote, h: 'Money & payments', items: ['The currency is the Uzbek som (UZS).', 'Local cards are Uzcard and Humo; Visa/Mastercard work in larger hotels, restaurants and malls.', 'Carry cash for bazaars and small shops. Exchange money at banks or official exchange points.'] },
      { icon: Bus, h: 'Getting around', items: ['Between cities: the “Afrosiyob” high-speed train links Tashkent, Samarkand and Bukhara.', 'In cities: Yandex Go and other ride-hailing apps; the Tashkent Metro is cheap and convenient.', 'Book train tickets in advance on the official railway website.'] },
      { icon: ShieldCheck, h: 'Documents', items: ['Always carry your passport.', 'Hotels register foreign guests automatically.', 'Some sites (e.g. the TV tower) ask for a passport.'] },
      { icon: Sun, h: 'Weather & dress', items: ['Best seasons: spring (April–May) and autumn (September–October).', 'Summer can reach +40°C — bring water, a hat and sunscreen.', 'Dress modestly when visiting mosques and shrines.'] },
      { icon: Wifi, h: 'Staying connected', items: ['Buy a SIM card with your passport at the airport or an operator office.', 'Most cafés and hotels offer free Wi-Fi.'] },
      { icon: Languages, h: 'Useful Uzbek phrases', items: ['Assalomu alaykum — Hello', 'Rahmat — Thank you', 'Qancha turadi? — How much is it?', 'Hisob, iltimos — The bill, please'] },
    ],
  },
};

export default function Info() {
  const { t, lang } = useI18n();
  const c = CONTENT[lang] || INFO_EXTRA[lang] || CONTENT.en;
  return (
    <main className="page">
      <h1 className="page-title"><InfoIcon size={26} /> {t('useful_title')}</h1>
      <section className="card emergency">
        <h2><PhoneCall size={20} /> {c.emergency}</h2>
        <div className="nums">{c.nums.map(([n, l]) => <a key={n} href={`tel:${n}`} className="num"><b>{n}</b><span>{l}</span></a>)}</div>
      </section>
      <div className="info-grid">
        {c.blocks.map(({ icon: Icon, h, items }) => (
          <section key={h} className="card">
            <h2><Icon size={20} /> {h}</h2>
            <ul className="bullets">{items.map((x) => <li key={x}>{x}</li>)}</ul>
          </section>
        ))}
      </div>
      <p className="muted small">ⓘ {t('data_note')}</p>
    </main>
  );
}
