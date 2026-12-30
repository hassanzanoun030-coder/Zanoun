import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, X, MessageSquare, Smile, Paperclip } from 'lucide-react';
import { toast } from 'sonner';
import { FullPageModal } from './common/FullPageModal';

interface Message {
  id: string;
  sender: 'user' | 'system';
  text: string;
  timestamp: Date;
  avatar?: string;
  userName?: string;
}

interface ChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAr: boolean;
  userName?: string;
  userAvatar?: string;
}

export const ChatModal: React.FC<ChatModalProps> = ({
  isOpen,
  onClose,
  isAr,
  userName = isAr ? 'أنت' : 'You',
  userAvatar = '👤'
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      sender: 'system',
      text: isAr
        ? '👋 مرحباً! كيف يمكنني مساعدتك اليوم؟'
        : '👋 Hello! How can I help you today?',
      timestamp: new Date(),
      avatar: '🤖',
      userName: isAr ? 'نظام المساعدة' : 'Support System'
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const generateResponse = (userMessage: string): string => {
    const lowerMessage = userMessage.toLowerCase();

    // Simple responses for Arabic and English
    const responses: { [key: string]: string } = {
      // Help/Support
      'help|مساعدة|help': isAr
        ? 'يمكنني مساعدتك في:\n✓ معلومات عن البرنامج\n✓ حل المشاكل التقنية\n✓ شرح الميزات\n✓ الدعم الفني'
        : "I can help you with:\n✓ Program information\n✓ Troubleshooting\n✓ Feature explanations\n✓ Technical support",
      
      // Greeting
      'hi|hello|السلام|مرحبا': isAr
        ? 'وعليكم السلام ورحمة الله وبركاته! 👋 كيف حالك؟'
        : 'Hello! 👋 How are you doing?',
      
      // Thanks
      'thanks|thank|شكر|شكراً': isAr
        ? '😊 على الرحب والسعة! هل هناك شيء آخر يمكنني مساعدتك به؟'
        : '😊 You\'re welcome! Is there anything else I can help with?',
      
      // Network/Firewall issues
      'network|firewall|جدار|شبكة|connection': isAr
        ? `🔧 مشاكل الشبكة/جدار الحماية:
        
1️⃣ تأكد من تشغيل التطبيق كمسؤول
2️⃣ شغّل ملف "allow-network-access.bat" بصلاحيات المدير
3️⃣ تحقق من أن الجهازين على نفس الشبكة المحلية
4️⃣ إذا استمرت المشكلة، أعد تشغيل جدار الحماية

هل تحتاج لمزيد من المساعدة؟`
        : `🔧 Network/Firewall Issues:
        
1️⃣ Run the app with Administrator privileges
2️⃣ Execute "allow-network-access.bat" with admin rights
3️⃣ Ensure both devices are on the same network
4️⃣ If issues persist, restart your firewall

Need more help?`,
      
      // Features
      'features|ميزات|feature': isAr
        ? `✨ المميزات الرئيسية:
        
📊 لوحة تحكم قوية
📈 تقارير مفصلة
👥 إدارة الموظفين
💰 نظام محاسبة متقدم
📱 واجهة سهلة الاستخدام
🔐 أمان عالي

أي منها تريد معرفة المزيد عنه؟`
        : `✨ Main Features:
        
📊 Powerful Dashboard
📈 Detailed Reports
👥 Employee Management
💰 Advanced Accounting System
📱 User-Friendly Interface
🔐 High Security

Which one would you like to know more about?`,
      
      // Getting started
      'start|بدء|how': isAr
        ? `🚀 للبدء:
        
1️⃣ افتح التطبيق
2️⃣ قم بتسجيل الدخول بحسابك
3️⃣ جرب لوحة التحكم
4️⃣ تصفح الأقسام المختلفة
5️⃣ اقرأ الدلائل المساعدة

هل تحتاج توجيه نحو قسم معين؟`
        : `🚀 Getting Started:
        
1️⃣ Open the application
2️⃣ Log in with your account
3️⃣ Explore the dashboard
4️⃣ Browse different sections
5️⃣ Read help guides

Need guidance on a specific section?`
    };

    // Find matching response
    for (const [key, response] of Object.entries(responses)) {
      const keywords = key.split('|');
      if (keywords.some(keyword => lowerMessage.includes(keyword.toLowerCase()))) {
        return response;
      }
    }

    // Default response
    return isAr
      ? '🤔 سؤال جيد! يمكنك استخدام "help" أو "مساعدة" لمعرفة كيفية يمكنني مساعدتك. أو اسأل عن: الشبكة، الميزات، البدء السريع... 😊'
      : '🤔 Good question! Try typing "help" to see what I can assist with. Or ask about: network, features, getting started... 😊';
  };

  const handleSendMessage = async () => {
    if (!inputValue.trim()) return;

    // Add user message
    const userMessage: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: inputValue,
      timestamp: new Date(),
      avatar: userAvatar,
      userName: userName
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    // Simulate response delay
    setTimeout(() => {
      const responseText = generateResponse(inputValue);
      const systemMessage: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'system',
        text: responseText,
        timestamp: new Date(),
        avatar: '🤖',
        userName: isAr ? 'نظام المساعدة' : 'Support System'
      };
      setMessages(prev => [...prev, systemMessage]);
      setIsLoading(false);
    }, 500 + Math.random() * 1000);
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <FullPageModal
          isOpen={isOpen}
          onClose={onClose}
          contentClassName="max-w-[450px] min-h-auto overflow-hidden p-0"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="bg-white rounded-3xl w-full h-[600px] sm:h-[700px] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div
              className={`${
                isAr ? 'bg-gradient-to-l' : 'bg-gradient-to-r'
              } from-blue-600 to-indigo-600 px-6 py-4 flex items-center justify-between text-white`}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-full">
                  <MessageSquare size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-lg">
                    {isAr ? 'المحادثة المباشرة' : 'Live Chat'}
                  </h3>
                  <p className="text-xs opacity-90">
                    {isAr ? 'نحن هنا لمساعدتك' : "We're here to help"}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-white/20 rounded-full transition-all"
              >
                <X size={20} />
              </button>
            </div>

            {/* Messages Container */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gradient-to-b from-blue-50 to-white">
              {messages.map((message) => (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${
                    message.sender === 'user' ? 'justify-end' : 'justify-start'
                  } ${isAr ? 'flex-row-reverse' : ''}`}
                >
                  <div
                    className={`flex items-end gap-2 ${
                      message.sender === 'user' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <div className="text-2xl">{message.avatar}</div>
                    <div
                      className={`max-w-xs px-4 py-2 rounded-2xl ${
                        message.sender === 'user'
                          ? 'bg-blue-600 text-white rounded-br-none'
                          : 'bg-gray-200 text-gray-900 rounded-bl-none'
                      }`}
                    >
                      <p className="text-xs opacity-75 mb-1">{message.userName}</p>
                      <p className="text-sm whitespace-pre-wrap">{message.text}</p>
                      <p
                        className={`text-xs ${isAr ? 'text-right' : 'text-left'} mt-1 ${
                          message.sender === 'user'
                            ? 'opacity-70'
                            : 'opacity-50'
                        }`}
                      >
                        {message.timestamp.toLocaleTimeString(isAr ? 'ar-SA' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </p>
                    </div>
                  </div>
                </motion.div>
              ))}

              {isLoading && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex justify-start"
                >
                  <div className="flex items-center gap-2">
                    <div className="text-2xl">🤖</div>
                    <div className="bg-gray-200 px-4 py-2 rounded-2xl rounded-bl-none">
                      <div className="flex gap-1">
                        {[0, 1, 2].map((i) => (
                          <motion.div
                            key={i}
                            animate={{ y: [0, -8, 0] }}
                            transition={{
                              duration: 0.6,
                              repeat: Infinity,
                              delay: i * 0.2
                            }}
                            className="w-2 h-2 bg-gray-600 rounded-full"
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="border-t border-gray-200 p-4 bg-white space-y-3">
              <div className="flex gap-2 items-center">
                <button
                  className="p-2 hover:bg-gray-100 rounded-full transition-all text-gray-500 hover:text-gray-700"
                  title={isAr ? 'أرسل ملف' : 'Send file'}
                >
                  <Paperclip size={20} />
                </button>
                <button
                  className="p-2 hover:bg-gray-100 rounded-full transition-all text-gray-500 hover:text-gray-700"
                  title={isAr ? 'إضافة تعبير' : 'Add emoji'}
                >
                  <Smile size={20} />
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder={isAr ? 'اكتب رسالتك هنا...' : 'Type your message...'}
                  className={`flex-1 border border-gray-300 rounded-2xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    isAr ? 'text-right' : ''
                  }`}
                  disabled={isLoading}
                />
                <button
                  onClick={handleSendMessage}
                  disabled={isLoading || !inputValue.trim()}
                  className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-2xl px-4 py-3 transition-all flex items-center gap-2 font-semibold"
                >
                  <Send size={18} />
                </button>
              </div>
              <p className="text-xs text-gray-500 text-center">
                {isAr
                  ? '💡 جرب: "مساعدة" أو "شبكة" أو "ميزات"'
                  : '💡 Try: "help" or "network" or "features"'}
              </p>
            </div>
          </motion.div>
      </FullPageModal>
      )}
    </AnimatePresence>
  );
};
