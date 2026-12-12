export type LearningPath = {
  id: string;
  title: string;
  description: string;
  icon: 'monitor' | 'wifi' | 'shield-check' | 'code' | 'folder-open';
  lessonSlugs: string[];
};

export const learningPaths: LearningPath[] = [
  {
    id: 'everyday-computer-skills',
    title: 'Освоить повседневные навыки',
    description: 'Разберитесь с файлами, браузером, почтой и установкой приложений.',
    icon: 'folder-open',
    lessonSlugs: ['file-management-basics', 'browser-and-search', 'email-basics', 'install-apps-safely'],
  },
  {
    id: 'computer-basics',
    title: 'Разобраться в компьютере',
    description: 'Познакомьтесь с устройством компьютера, основными действиями и съёмными носителями.',
    icon: 'monitor',
    lessonSlugs: [
      'parts-of-a-computer',
      'choose-a-computer',
      'keyboard-and-mouse-basics',
      'windows-desktop-basics',
      'usb-drives-safely',
    ],
  },
  {
    id: 'home-internet',
    title: 'Настроить домашний интернет',
    description: 'Разберитесь в роутере, настройте Wi-Fi и подключите общие устройства.',
    icon: 'wifi',
    lessonSlugs: ['internet-ip-router', 'home-wifi-setup', 'share-printer-folder'],
  },
  {
    id: 'account-safety',
    title: 'Защитить свои аккаунты',
    description: 'Создайте безопасные привычки и знайте, что делать при подозрительном сообщении.',
    icon: 'shield-check',
    lessonSlugs: ['passwords-two-factor', 'phishing', 'antivirus-updates-wifi'],
  },
  {
    id: 'first-code',
    title: 'Попробовать программирование',
    description: 'Напишите первую команду, измените пример и посмотрите, как оживает веб-страница.',
    icon: 'code',
    lessonSlugs: ['programming-first-steps', 'javascript-exercise', 'javascript-basics'],
  },
];
