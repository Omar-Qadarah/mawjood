export default function DirectorySearchForm({ value, onSearch, t, children }) {
    function submit(event) {
        event.preventDefault();
        event.currentTarget.querySelector('input[type="search"]')?.blur();
        onSearch(value);
    }

    return (
        <form className="directory-hero-search" role="search" onSubmit={submit}>
            {children}
            <button className="directory-action" type="submit">{t('بحث', 'Search')}</button>
        </form>
    );
}
