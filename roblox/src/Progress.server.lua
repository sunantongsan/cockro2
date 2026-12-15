local Players=game:GetService("Players")
local shared=game:GetService("ReplicatedStorage"):WaitForChild("PotDuck")
local rules=require(shared:WaitForChild("Rules"))
local levels=require(shared:WaitForChild("Levels"))
local http=game:GetService("HttpService")
local db=not game:GetService("RunService"):IsStudio() and game:GetService("DataStoreService"):GetDataStore("PotDuckFirstPond_v1")
local sessions={}
Players.CharacterAutoLoads=false

-- Older saves contain only the best stars, indexed by level number.
local function balance(data)
    local earned=0
    for i=1,#levels do
        if (data[tostring(i)] or 0)>0 then earned=earned+rules.clearCoins end
    end
    return earned-(data.spent or 0)
end
local function publish(player,session,data)
    session.data=data
    for i=1,#levels do player:SetAttribute("PondStars"..i,data[tostring(i)] or 0) end
    player:SetAttribute("PondCoins",balance(data))
    player:SetAttribute("PondReady",true)
end
local function save(player,session,change)
    local data
    if db then
        data=db:UpdateAsync(tostring(player.UserId),function(old)
            return change(old or {})
        end)
    else
        data=change(session.data)
    end
    if data then publish(player,session,data) end
    return data
end
local function replay(level,history,paid)
    if type(history)~="table" or #history>#level.ducks+level.wakeTaps+4 then return end
    local state=rules.begin(level)
    for i=1,#history do
        local id=history[i]
        if type(id)~="number" or not level.ducks[id] then return end
        if paid and i<=#paid and paid[i]~=id then return end
        local result=rules.tap(state,id)
        if result=="ignore" then return end
        if paid and i==#paid then
            if result~="lost" then return end
            state.hearts=1
        end
    end
    return state
end
local function action(player,session,cmd,index,token,history)
    if not session.data then
        local data=db and db:GetAsync(tostring(player.UserId)) or {}
        publish(player,session,data)
    end
    if cmd=="load" then return true end
    if type(index)~="number" or not levels[index] then return false end
    if index>1 and (session.data[tostring(index-1)] or 0)==0 then return false end
    if cmd=="begin" then
        session.round={index=index,token=http:GenerateGUID(false)}
        return session.round.token
    end
    local round=session.round
    if not round or token~=round.token or index~=round.index then return false end
    if cmd=="buy" then
        if round.done then return false end
        if round.paid then return true end
        local state=replay(levels[index],history)
        if not state or state.hearts~=0 then return false end
        local data=save(player,session,function(old)
            if old.receipt~=token and balance(old)>=rules.heartCost then
                old.spent=(old.spent or 0)+rules.heartCost
                old.receipt=token
            end
            return old
        end)
        if data.receipt~=token then return false end
        round.paid=table.clone(history)
        return true
    elseif cmd=="finish" then
        if round.done then return true end
        local state=replay(levels[index],history,round.paid)
        if not state or not state.finished then return false end
        local stars=rules.stars(state)
        local key=tostring(index)
        if stars>(session.data[key] or 0) then
            save(player,session,function(old)
                old[key]=math.max(old[key] or 0,stars)
                return old
            end)
        end
        round.done=true
        return true
    end
    return false
end
Players.PlayerRemoving:Connect(function(player) sessions[player]=nil end)
shared:WaitForChild("PondAction").OnServerInvoke=function(player,...)
    local session=sessions[player]
    if not session then session={}; sessions[player]=session end
    if session.busy then return false end
    session.busy=true
    local ok,result=pcall(action,player,session,...)
    session.busy=false
    if not ok then warn("Pot Duck could not complete the requested save"); return false end
    return result
end
