import Skeleton from '../Skeleton';
import Toast from '../Toast';

export default function TableState({ loading, loadingLabel, error, errorLabel, onRetry, retryLabel, emptyLabel, children }) {
    return <div className="admin-review-empty">
        {loading ? <Skeleton variant="table" label={loadingLabel} /> : error ? <>
            <Toast error>{errorLabel}</Toast>
            <button className="admin-outline" type="button" onClick={onRetry}>{retryLabel}</button>
        </> : <>
            <p role="status">{emptyLabel}</p>
            {children}
        </>}
    </div>;
}
