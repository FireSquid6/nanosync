package org.nanosync.mobile;

import org.json.JSONObject;
import org.junit.Test;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public final class IdleSyncScheduleTest {
    private static final String REVISION = "213bb646-0dca-4895-a7bd-498d824c2af1";

    private JSONObject head() throws Exception {
        return new JSONObject().put("protocolVersion", 1).put("status", "head")
                .put("revisionId", REVISION).put("sequence", 42);
    }

    @Test public void identicalHeadBacksOffWithoutMovingLocalScanDeadline() throws Exception {
        IdleSyncSchedule idle = new IdleSyncSchedule(REVISION, 42, 0);
        assertFalse(idle.pollDue(4_999));
        assertTrue(idle.pollDue(5_000));
        assertTrue(idle.acceptHead(head(), 5_000));
        assertFalse(idle.pollDue(14_999));
        assertTrue(idle.pollDue(15_000));
        assertTrue(idle.acceptHead(head(), 15_000));
        assertFalse(idle.pollDue(20_000));
        assertFalse(idle.scanDue(19_999));
        assertTrue(idle.scanDue(20_000));
        assertFalse(idle.acceptHead(head(), 20_000));
    }

    @Test public void onlyTheExactVerifiedHeadCanSuppressAFullPass() throws Exception {
        IdleSyncSchedule idle = new IdleSyncSchedule(REVISION, 42, 0);
        assertFalse(idle.acceptHead(null, 5_000));
        assertFalse(idle.acceptHead(head().put("revisionId", "different"), 5_000));
        assertFalse(idle.acceptHead(head().put("sequence", 41), 5_000));
        assertFalse(idle.acceptHead(head().put("sequence", "42"), 5_000));
        assertFalse(idle.acceptHead(head().put("protocolVersion", true), 5_000));
        assertTrue(idle.pollDue(5_000));
    }
}
