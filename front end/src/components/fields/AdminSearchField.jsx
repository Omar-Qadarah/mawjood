import AdminIcon from '../layout/AdminIcon';
import ManagementSearchInput from './ManagementSearchInput';

export default function AdminSearchField({ children, ...input }) {
    const Wrapper = children ? 'div' : 'label';
    return <Wrapper className="admin-review-search">
        <AdminIcon name="search" />
        <ManagementSearchInput {...input} />
        {children}
    </Wrapper>;
}
