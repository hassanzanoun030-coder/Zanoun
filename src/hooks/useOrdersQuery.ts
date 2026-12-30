import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';

// إعداد Axios (يمكنك نقله لملف مستقل)
const api = axios.create({
  baseURL: '/api', // استبدل بـ URL الـ Backend الخاص بك
});

export const useOrdersQuery = (page: number = 1, limit: number = 10) => {
  const queryClient = useQueryClient();

  // 1. جلب البيانات (Read)
  const ordersQuery = useQuery({
    queryKey: ['operation-orders', page, limit],
    queryFn: async () => {
      // نرسل رقم الصفحة والحد الأقصى للعناصر في الطلب
      const { data } = await api.get(`/orders?page=${page}&limit=${limit}`);
      // نتوقع أن يعيد الـ API كائناً يحتوي على المصفوفة وإجمالي الصفحات
      return data; // مثال: { data: [...], totalPages: 5 }
    },
    // تحسين الاستقرار: الحفاظ على البيانات القديمة أثناء التحميل لمنع الوميض
    placeholderData: (previousData) => previousData,
    // إعادة المحاولة مرتين في حال فشل الطلب بسبب الشبكة
    retry: 2,
    staleTime: 1000 * 60 * 5, // البيانات تعتبر "طازجة" لمدة 5 دقائق
  });

  // 2. حذف أمر تشغيل (Delete)
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/orders/${id}`);
    },
    onSuccess: () => {
      // تحديث الجدول تلقائياً بعد الحذف دون إعادة تحميل الصفحة
      queryClient.invalidateQueries({ queryKey: ['operation-orders'] });
    },
  });

  // 3. تحديث حالة (Update)
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await api.patch(`/orders/${id}`, { status });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['operation-orders'] }),
  });

  return { ordersQuery, deleteMutation, updateStatusMutation };
};