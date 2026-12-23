import useMobileLayout from '../../customer/useMobileLayout';

export default function ManagementSearchInput({ language, placeholder, ...input }) {
    const mobile = useMobileLayout();
    const hint = language === 'ar' ? 'بحث' : 'Search';
    return <input {...input} type="search" placeholder={mobile ? hint : placeholder} />;
}
