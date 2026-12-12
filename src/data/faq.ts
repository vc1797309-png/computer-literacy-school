export type QuickAnswerRecord = {
  id: string;
  question: string;
  preview: string;
  articleSlug: string;
};

// These short answers point to full articles; the canonical article text stays in one place.
export const quickAnswers: QuickAnswerRecord[] = [
  {
    id: "usb-safe-removal",
    question: "Как безопасно извлечь флешку?",
    preview: "Сначала завершите копирование и закройте файлы на накопителе.",
    articleSlug: "usb-drives-safely",
  },
  {
    id: "email-access",
    question: "Не получается войти в почту — что проверить?",
    preview: "Проверьте адрес сайта, раскладку клавиатуры и способ восстановления доступа.",
    articleSlug: "email-basics",
  },
  {
    id: "blue-screen",
    question: "Появился синий экран: что делать?",
    preview: "Запишите код ошибки и не запускайте случайные средства «починки».",
    articleSlug: "blue-screen-first-aid",
  },
  {
    id: "backup-files",
    question: "Как сделать резервную копию?",
    preview: "Сохраните отдельную копию и заранее проверьте, что файлы открываются.",
    articleSlug: "backup-and-recovery-basics",
  },
  {
    id: "no-internet",
    question: "Пропал интернет — с чего начать?",
    preview: "Проверьте, затронута ли одна программа или все устройства в сети.",
    articleSlug: "no-internet-troubleshooting",
  },
  {
    id: "slow-computer",
    question: "Почему компьютер работает медленно?",
    preview: "Начните с безопасных проверок загрузки, свободного места и обновлений.",
    articleSlug: "slow-computer",
  },
  {
    id: "wifi-setup",
    question: "Как подключиться к домашнему Wi‑Fi?",
    preview: "Найдите название сети и вводите пароль только в настройках устройства.",
    articleSlug: "home-wifi-setup",
  },
  {
    id: "password-safety",
    question: "Каким должен быть надёжный пароль?",
    preview: "Используйте уникальные фразы и дополнительное подтверждение входа.",
    articleSlug: "passwords-two-factor",
  },
  {
    id: "computer-no-power",
    question: "Компьютер не включается — что проверить?",
    preview: "Начните с питания и внешних подключений; корпус разбирать не нужно.",
    articleSlug: "computer-no-power",
  },
  {
    id: "no-sound",
    question: "Почему не слышно звук?",
    preview: "Проверьте выбранное устройство вывода, громкость и подключение.",
    articleSlug: "no-sound-troubleshooting",
  },
  {
    id: "phishing",
    question: "Как распознать фишинговое сообщение?",
    preview: "Не открывайте ссылки, пока не проверите отправителя и адрес сайта.",
    articleSlug: "phishing",
  },
  {
    id: "files-and-folders",
    question: "Как навести порядок в файлах?",
    preview: "Создайте понятные папки и сначала разберитесь, где хранится оригинал.",
    articleSlug: "file-management-basics",
  },
];
