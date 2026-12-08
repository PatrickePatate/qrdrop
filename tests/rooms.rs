use laravel::testing::prelude::*;

#[laravel::test]
async fn the_send_and_receive_pages_render(app: Application) {
    app.get("/").await.assert_ok();
    app.get("/r/abcd1234").await.assert_ok();
}

#[laravel::test]
async fn a_peer_reads_back_the_signal_the_other_stored(app: Application) {
    app.get("/api/rooms/abcd1234/offer").await.assert_not_found();

    app.put("/api/rooms/abcd1234/offer").json(json!({ "sdp": "v=0\r\n" })).await.assert_ok();

    app.get("/api/rooms/abcd1234/offer")
        .await
        .assert_ok()
        .assert_json(json!({ "sdp": "v=0\r\n" }));
    app.get("/api/rooms/abcd1234/answer").await.assert_not_found();
}

#[laravel::test]
async fn signals_reject_unknown_kinds_and_bad_rooms(app: Application) {
    app.put("/api/rooms/abcd1234/secret").json(json!({ "sdp": "v=0" })).await.assert_not_found();
    app.put("/api/rooms/x/offer").json(json!({ "sdp": "v=0" })).await.assert_not_found();
    app.put("/api/rooms/abcd1234/offer").json(json!({ "sdp": "" })).await.assert_unprocessable();
}
